// Transport di memori untuk tes sesi: pesan diserialisasi JSON seperti di jaringan sungguhan,
// dan setiap byte yang dikirim host dihitung (siaran ke n klien dihitung n kali).
import { TransportFailure, type Transport, type TransportFactory } from '../../src/mp/transport';

// ---------------------------------------------------------------- sesi lewat transport di memori
export function memoryNet() {
  const stats = { hostBytes: 0, hostMsgs: 0, clientBytes: 0 };
  const rooms = new Map<string, { host: Mem; clients: Map<string, Mem> }>();
  let n = 0;
  class Mem implements Transport {
    msg: (from: string, m: unknown) => void = () => {};
    peer: (id: string, j: boolean) => void = () => {};
    closeCb: (r: string) => void = () => {};
    constructor(readonly selfId: string, readonly isHost: boolean, readonly code: string) {}
    send(to: string, m: unknown) {
      const r = rooms.get(this.code)!;
      const json = JSON.stringify(m);
      const copy = JSON.parse(json);
      if (this.isHost) {
        const n = to === '*' ? r.clients.size : 1;
        stats.hostBytes += json.length * n;
        stats.hostMsgs += n;
      } else stats.clientBytes += json.length;
      queueMicrotask(() => {
        if (!this.isHost) r.host.msg(this.selfId, copy);
        else if (to === '*') r.clients.forEach((c) => c.msg(this.selfId, copy));
        else r.clients.get(to)?.msg(this.selfId, copy);
      });
    }
    onMessage(cb: (from: string, m: unknown) => void) { this.msg = cb; }
    onPeer(cb: (id: string, j: boolean) => void) { this.peer = cb; }
    onClose(cb: (r: string) => void) { this.closeCb = cb; }
    close() {
      const r = rooms.get(this.code);
      if (!r) return;
      if (this.isHost) { rooms.delete(this.code); r.clients.forEach((c) => c.closeCb('host-left')); }
      else { r.clients.delete(this.selfId); r.host.peer(this.selfId, false); }
    }
  }
  const f: TransportFactory = {
    async host(code) {
      if (rooms.has(code)) throw new TransportFailure('taken');
      const h = new Mem(`h${n++}-${crypto.randomUUID()}`, true, code);
      rooms.set(code, { host: h, clients: new Map() });
      return h;
    },
    async join(code) {
      const r = rooms.get(code);
      if (!r) throw new TransportFailure('not-found');
      const c = new Mem(`c${n++}-${crypto.randomUUID()}`, false, code);
      r.clients.set(c.selfId, c);
      r.host.peer(c.selfId, true);
      return c;
    },
  };
  return Object.assign(f, { stats });
}

