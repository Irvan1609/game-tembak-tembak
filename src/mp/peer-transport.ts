// Koneksi lewat PeerJS: WebRTC data channel langsung antar-HP. Server perantara publik PeerJS
// (0.peerjs.com) hanya dipakai untuk saling menemukan dan, bila jaringan memblokir koneksi langsung,
// sebagai relay TURN. Isi pesan game tidak disimpan di sana. Dimuat dinamis: mode solo tidak memuatnya.
import type { DataConnection, Peer as PeerT } from 'peerjs';
import { TransportFailure, type Transport, type TransportFactory } from './transport';

const PREFIX = 'kitar-v1-';
const TIMEOUT_MS = 15_000;

async function newPeer(id?: string): Promise<PeerT> {
  const { Peer } = await import('peerjs');
  return new Promise((resolve, reject) => {
    const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
    const t = setTimeout(() => { p.destroy(); reject(new TransportFailure('network', 'timeout')); }, TIMEOUT_MS);
    p.once('open', () => { clearTimeout(t); resolve(p); });
    p.once('error', (e: { type?: string; message?: string }) => {
      clearTimeout(t);
      p.destroy();
      reject(new TransportFailure(e.type === 'unavailable-id' ? 'taken' : e.type === 'browser-incompatible' ? 'unsupported' : 'network', e.message));
    });
  });
}

class PeerTransport implements Transport {
  private msgCb: ((from: string, m: unknown) => void) | null = null;
  private pending: [string, unknown][] = [];
  private peerCb: (id: string, joined: boolean) => void = () => {};
  private closeCb: (r: string) => void = () => {};
  private conns = new Map<string, DataConnection>();
  private closed = false;

  constructor(private peer: PeerT, readonly isHost: boolean, hostConn?: DataConnection) {
    if (isHost) {
      peer.on('connection', (c) => {
        c.on('open', () => {
          this.conns.set(c.peer, c);
          this.peerCb(c.peer, true);
        });
        this.wire(c);
      });
    } else if (hostConn) {
      this.conns.set(hostConn.peer, hostConn);
      this.wire(hostConn);
    }
    // sinyal ke server perantara putus: koneksi langsung yang sudah ada tetap jalan, coba sambung lagi
    peer.on('disconnected', () => { if (!this.closed) setTimeout(() => !this.closed && peer.reconnect(), 1500); });
    peer.on('error', (e: { type?: string }) => { if (!isHost && e.type === 'network') this.closeCb('network'); });
    addEventListener('pagehide', () => this.close());
  }

  get selfId() {
    return this.peer.id;
  }

  private wire(c: DataConnection) {
    c.on('data', (d) => this.deliver(c.peer, d));
    c.on('close', () => {
      if (this.closed) return;
      this.conns.delete(c.peer);
      if (this.isHost) this.peerCb(c.peer, false);
      else this.closeCb('host-left');
    });
    c.on('error', () => c.close());
  }

  private deliver(from: string, m: unknown) {
    if (this.msgCb) this.msgCb(from, m);
    else this.pending.push([from, m]);
  }

  send(to: string, m: unknown) {
    if (this.closed) return;
    if (!this.isHost || to === '*') for (const c of this.conns.values()) { if (c.open) void c.send(m); }
    else { const c = this.conns.get(to); if (c?.open) void c.send(m); }
  }
  onMessage(cb: (from: string, m: unknown) => void) {
    this.msgCb = cb;
    for (const [f, m] of this.pending.splice(0)) cb(f, m);
  }
  onPeer(cb: (id: string, joined: boolean) => void) { this.peerCb = cb; }
  onClose(cb: (r: string) => void) { this.closeCb = cb; }
  close() {
    if (this.closed) return;
    this.closed = true;
    for (const c of this.conns.values()) c.close();
    this.peer.destroy();
  }
}

export const peerTransport: TransportFactory = {
  async host(code) {
    const peer = await newPeer(PREFIX + code);
    return new PeerTransport(peer, true);
  },
  async join(code) {
    const peer = await newPeer();
    const conn = await new Promise<DataConnection>((resolve, reject) => {
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      const fail = (kind: 'not-found' | 'network', why = '') => { clearTimeout(t); peer.destroy(); reject(new TransportFailure(kind, why)); };
      const t = setTimeout(() => fail('network', 'timeout'), TIMEOUT_MS);
      c.once('open', () => { clearTimeout(t); resolve(c); });
      peer.once('error', (e: { type?: string; message?: string }) => fail(e.type === 'peer-unavailable' ? 'not-found' : 'network', e.message));
    });
    return new PeerTransport(peer, false, conn);
  },
};
