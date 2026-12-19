// Lapisan koneksi yang bisa ditukar. Default: PeerJS (WebRTC langsung antar-HP, server perantara
// publik hanya untuk saling menemukan). "local": BroadcastChannel antar-tab di satu browser,
// dipakai tes e2e dan untuk mencoba tanpa internet. Firebase dsb. tinggal menambah satu implementasi.

export type TransportError = 'not-found' | 'taken' | 'network' | 'unsupported';

export interface Transport {
  readonly selfId: string;
  readonly isHost: boolean;
  /** Host: ke satu klien atau semua ('*'). Klien: selalu ke host, `to` diabaikan. */
  send(to: string, msg: unknown): void;
  onMessage(cb: (from: string, msg: unknown) => void): void;
  /** Host saja: klien tersambung atau putus. */
  onPeer(cb: (id: string, joined: boolean) => void): void;
  /** Koneksi ke host/room terputus (klien) atau server perantara hilang. */
  onClose(cb: (reason: string) => void): void;
  close(): void;
}

export interface TransportFactory {
  host(code: string): Promise<Transport>;
  join(code: string): Promise<Transport>;
}

export class TransportFailure extends Error {
  constructor(readonly kind: TransportError, detail = '') {
    super(`${kind}${detail ? `: ${detail}` : ''}`);
  }
}

const rid = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------- BroadcastChannel
type LocalFrame =
  | { k: 'probe'; from: string }
  | { k: 'exists'; to: string; from: string }
  | { k: 'join'; from: string }
  | { k: 'accept'; to: string; from: string }
  | { k: 'leave'; from: string }
  | { k: 'msg'; from: string; to: string; m: unknown };

class LocalTransport implements Transport {
  private msgCb: ((from: string, m: unknown) => void) | null = null;
  private pending: [string, unknown][] = [];
  private peerCb: (id: string, joined: boolean) => void = () => {};
  private closeCb: (r: string) => void = () => {};
  private peers = new Set<string>();
  private open = true;

  constructor(private ch: BroadcastChannel, readonly selfId: string, readonly isHost: boolean, private hostId: string) {
    ch.onmessage = (e: MessageEvent<LocalFrame>) => this.frame(e.data);
    addEventListener('pagehide', () => this.close());
  }

  private frame(f: LocalFrame) {
    if (!this.open) return;
    if (this.isHost) {
      if (f.k === 'probe') this.ch.postMessage({ k: 'exists', to: f.from, from: this.selfId } satisfies LocalFrame);
      else if (f.k === 'join') {
        this.peers.add(f.from);
        this.ch.postMessage({ k: 'accept', to: f.from, from: this.selfId } satisfies LocalFrame);
        this.peerCb(f.from, true);
      } else if (f.k === 'leave' && this.peers.delete(f.from)) this.peerCb(f.from, false);
      else if (f.k === 'msg' && f.to === this.selfId && this.peers.has(f.from)) this.deliver(f.from, f.m);
    } else {
      if (f.k === 'leave' && f.from === this.hostId) this.closeCb('host-left');
      else if (f.k === 'msg' && f.from === this.hostId && (f.to === this.selfId || f.to === '*')) this.deliver(f.from, f.m);
    }
  }

  send(to: string, m: unknown) {
    if (!this.open) return;
    this.ch.postMessage({ k: 'msg', from: this.selfId, to: this.isHost ? to : this.hostId, m } satisfies LocalFrame);
  }
  /** Pesan yang datang sebelum onMessage dipasang disimpan dulu, tidak hilang. */
  private deliver(from: string, m: unknown) {
    if (this.msgCb) this.msgCb(from, m);
    else this.pending.push([from, m]);
  }
  onMessage(cb: (from: string, m: unknown) => void) {
    this.msgCb = cb;
    for (const [f, m] of this.pending.splice(0)) cb(f, m);
  }
  onPeer(cb: (id: string, joined: boolean) => void) { this.peerCb = cb; }
  onClose(cb: (r: string) => void) { this.closeCb = cb; }
  close() {
    if (!this.open) return;
    this.ch.postMessage({ k: 'leave', from: this.selfId } satisfies LocalFrame);
    this.open = false;
    this.ch.close();
  }
}

function waitFrame(ch: BroadcastChannel, match: (f: LocalFrame) => boolean, ms: number) {
  return new Promise<boolean>((resolve) => {
    const t = setTimeout(() => { ch.removeEventListener('message', h); resolve(false); }, ms);
    const h = (e: MessageEvent<LocalFrame>) => {
      if (match(e.data)) { clearTimeout(t); ch.removeEventListener('message', h); resolve(true); }
    };
    ch.addEventListener('message', h);
  });
}

export const localTransport: TransportFactory = {
  async host(code) {
    if (typeof BroadcastChannel === 'undefined') throw new TransportFailure('unsupported');
    const ch = new BroadcastChannel(`kitar-room-${code}`);
    const id = `h-${rid()}`;
    const seen = waitFrame(ch, (f) => f.k === 'exists' && f.to === id, 250);
    ch.postMessage({ k: 'probe', from: id } satisfies LocalFrame);
    if (await seen) { ch.close(); throw new TransportFailure('taken'); }
    return new LocalTransport(ch, id, true, id);
  },
  async join(code) {
    if (typeof BroadcastChannel === 'undefined') throw new TransportFailure('unsupported');
    const ch = new BroadcastChannel(`kitar-room-${code}`);
    const id = `c-${rid()}`;
    let hostId = '';
    const findHost = waitFrame(ch, (f) => f.k === 'exists' && f.to === id, 1500);
    ch.postMessage({ k: 'probe', from: id } satisfies LocalFrame);
    if (!(await findHost)) { ch.close(); throw new TransportFailure('not-found'); }
    const accepted = waitFrame(ch, (f) => {
      if (f.k !== 'accept' || f.to !== id) return false;
      hostId = f.from;
      return true;
    }, 1500);
    ch.postMessage({ k: 'join', from: id } satisfies LocalFrame);
    if (!(await accepted)) { ch.close(); throw new TransportFailure('not-found'); }
    return new LocalTransport(ch, id, false, hostId);
  },
};
