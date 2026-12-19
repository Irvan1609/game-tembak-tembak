// Sesi room: satu kelas untuk host maupun klien. Host juga pemain; pesannya ke diri sendiri
// lewat jalur lokal, jadi layar host dan klien memakai kode yang sama.
import { Match, DEFAULT_CONFIG } from './match';
import {
  MAX_PLAYERS, PROTOCOL_VERSION, parseClientMsg, type ClientMsg, type HostMsg, type LobbyPlayer, type MatchConfig,
  type MatchEvent, type MatchSnap, type RejectReason, type Standing,
} from './protocol';
import { newRoomCode } from './room-code';
import { TransportFailure, type Transport, type TransportFactory } from './transport';
import type { ColorSig } from './color-sig';
import type { WeaponClass } from '../data/balance';

export interface Profile {
  name: string;
  sig: ColorSig | null;
}

export interface SessionEvents {
  lobby(players: LobbyPlayer[], config: MatchConfig): void;
  start(config: MatchConfig, names: Record<string, string>): void;
  state(s: MatchSnap): void;
  events(e: MatchEvent[]): void;
  end(standings: Standing[]): void;
  closed(reason: 'host-left' | 'network' | 'rejected-full' | 'rejected-started' | 'rejected-version' | 'left'): void;
}

const TICK_MS = 100;
const STATE_EVERY_MS = 250;
const PING_MS = 2000;
/** Tanpa kabar selama ini = dianggap putus. Longgar, karena HP lambat bisa tersendat saat deteksi. */
const SILENCE_MS = 20_000;

export class MpSession {
  readonly role: 'host' | 'client';
  selfId = '';
  private on: Partial<SessionEvents> = {};
  private closedFlag = false;
  // host
  private players = new Map<string, LobbyPlayer>();
  private config: MatchConfig = { ...DEFAULT_CONFIG };
  match: Match | null = null;
  private tickTimer: ReturnType<typeof setInterval> | undefined;
  private lastState = 0;
  private lastSeen = new Map<string, number>();
  // klien
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private hostSeen = performance.now();
  private welcomed = false;

  private constructor(private t: Transport, readonly code: string, public profile: Profile) {
    this.role = t.isHost ? 'host' : 'client';
    this.selfId = t.selfId;
    t.onMessage((from, raw) => (this.role === 'host' ? this.fromClient(from, raw) : this.fromHost(raw as HostMsg)));
    t.onClose((r) => this.finish(r === 'host-left' ? 'host-left' : 'network'));
    if (this.role === 'host') {
      this.players.set(this.selfId, { id: this.selfId, name: profile.name, sig: profile.sig, ready: false, compass: false, host: true });
      t.onPeer((id, joined) => {
        if (joined) this.lastSeen.set(id, performance.now());
        else this.dropPlayer(id);
      });
      this.tickTimer = setInterval(() => this.hostTick(), TICK_MS);
    } else {
      this.pingTimer = setInterval(() => {
        this.t.send('host', { t: 'ping' } satisfies ClientMsg);
        if (performance.now() - this.hostSeen > SILENCE_MS) this.finish('network');
      }, PING_MS);
      this.t.send('host', { t: 'hello', v: PROTOCOL_VERSION, name: profile.name, sig: profile.sig } satisfies ClientMsg);
    }
  }

  static async host(f: TransportFactory, profile: Profile, codeGen = newRoomCode) {
    for (let i = 0; ; i++) {
      const code = codeGen();
      try {
        return new MpSession(await f.host(code), code, profile);
      } catch (e) {
        if (!(e instanceof TransportFailure && e.kind === 'taken') || i >= 4) throw e;
      }
    }
  }

  static async join(f: TransportFactory, code: string, profile: Profile) {
    return new MpSession(await f.join(code), code, profile);
  }

  listen(on: Partial<SessionEvents>) {
    this.on = on;
    if (this.role === 'host') this.broadcastLobby();
  }

  // ------------------------------------------------------------------ aksi pemain
  private toHost(m: ClientMsg) {
    if (this.role === 'host') this.fromClient(this.selfId, m);
    else this.t.send('host', m);
  }

  setProfile(p: Profile) {
    this.profile = p;
    this.toHost({ t: 'profile', name: p.name, sig: p.sig });
  }
  setReady(ready: boolean, compass = false) {
    this.toHost({ t: 'ready', ready, compass });
  }
  private lastHeading: number | null = null;
  private lastHeadingAt = 0;
  /** Kirim arah kompas bila berubah > 2° (atau tiap 2 detik), saat bertanding saja. */
  setHeading(h: number | null) {
    const now = performance.now();
    const moved = h === null || this.lastHeading === null ? h !== this.lastHeading : Math.abs(((h - this.lastHeading + 540) % 360) - 180) > 2;
    if (!moved && now - this.lastHeadingAt < 2000) return;
    this.lastHeading = h;
    this.lastHeadingAt = now;
    this.toHost({ t: 'heading', h });
  }
  reportHit(target: string, weapon: WeaponClass, head: boolean) {
    this.toHost({ t: 'hit', target, weapon, head });
  }

  /** Host: ubah aturan pertandingan berikutnya. */
  setConfig(c: Partial<MatchConfig>) {
    if (this.role !== 'host' || this.match) return;
    this.config = { ...this.config, ...c };
    this.broadcastLobby();
  }

  /** Host: bisa mulai bila minimal 2 pemain dan semua sudah siap. */
  canStart() {
    const ps = [...this.players.values()];
    return this.role === 'host' && !this.match && ps.length >= 2 && ps.every((p) => p.ready);
  }

  start() {
    if (!this.canStart()) return false;
    const ps = [...this.players.values()];
    this.match = new Match(ps, this.config, performance.now());
    this.lastState = 0;
    this.broadcast({ t: 'start', config: this.config, names: Object.fromEntries(ps.map((p) => [p.id, p.name])) });
    this.hostTick();
    return true;
  }

  leave() {
    this.finish('left');
  }

  // ------------------------------------------------------------------ host
  private send(to: string, m: HostMsg) {
    if (to === this.selfId) this.fromHost(m);
    else this.t.send(to, m);
  }
  private broadcast(m: HostMsg) {
    this.t.send('*', m);
    this.fromHost(m);
  }
  private broadcastLobby() {
    this.broadcast({ t: 'lobby', players: [...this.players.values()], config: this.config });
  }

  private fromClient(from: string, raw: unknown) {
    const m = parseClientMsg(raw);
    if (!m) return;
    if (from !== this.selfId) this.lastSeen.set(from, performance.now());
    switch (m.t) {
      case 'hello': {
        const reject = (reason: RejectReason) => this.t.send(from, { t: 'reject', reason } satisfies HostMsg);
        if (m.v !== PROTOCOL_VERSION) return reject('version');
        if (this.match) return reject('started');
        if (this.players.size >= MAX_PLAYERS && !this.players.has(from)) return reject('full');
        this.players.set(from, { id: from, name: m.name, sig: m.sig, ready: false, compass: false, host: false });
        this.send(from, { t: 'welcome', you: from });
        this.broadcastLobby();
        break;
      }
      case 'profile': {
        const p = this.players.get(from);
        if (p) Object.assign(p, { name: m.name, sig: m.sig });
        if (p && !this.match) this.broadcastLobby();
        break;
      }
      case 'ready': {
        const p = this.players.get(from);
        if (p && (p.ready !== m.ready || p.compass !== m.compass)) {
          p.ready = m.ready;
          p.compass = m.compass;
          if (!this.match) this.broadcastLobby();
        }
        break;
      }
      case 'hit': {
        if (!this.match || !this.players.has(from)) return;
        const ev = this.match.applyHit(from, m.target, m.weapon, m.head, performance.now());
        if (ev?.length) {
          this.broadcast({ t: 'events', e: ev });
          this.pushState(true);
        }
        break;
      }
      case 'heading':
        this.match?.setHeading(from, m.h);
        break;
      case 'ping':
        if (from !== this.selfId) this.t.send(from, { t: 'pong' } satisfies HostMsg);
        break;
    }
  }

  private dropPlayer(id: string) {
    this.lastSeen.delete(id);
    if (!this.players.delete(id)) return;
    if (this.match) {
      const ev = this.match.remove(id);
      if (ev.length) this.broadcast({ t: 'events', e: ev });
      this.pushState(true);
    } else this.broadcastLobby();
  }

  private hostTick() {
    const now = performance.now();
    for (const [id, seen] of this.lastSeen) if (now - seen > SILENCE_MS) this.dropPlayer(id);
    if (!this.match) return;
    const ev = this.match.tick(now);
    if (ev.length) this.broadcast({ t: 'events', e: ev });
    this.pushState(ev.length > 0);
  }

  private pushState(force: boolean) {
    const m = this.match;
    if (!m) return;
    const now = performance.now();
    if (force || now - this.lastState >= STATE_EVERY_MS || m.phase === 'ended') {
      this.lastState = now;
      this.broadcast({ t: 'state', s: m.snapshot(now) });
    }
    if (m.phase === 'ended') {
      this.match = null;
      this.broadcast({ t: 'end', standings: m.standings() });
      this.broadcastLobby();
    }
  }

  // ------------------------------------------------------------------ klien (dan host untuk dirinya)
  private fromHost(m: HostMsg) {
    this.hostSeen = performance.now();
    switch (m.t) {
      case 'welcome':
        this.welcomed = true;
        this.selfId = m.you;
        break;
      case 'reject':
        this.finish(`rejected-${m.reason}` as const);
        break;
      case 'lobby':
        if (this.role === 'host' || this.welcomed) this.on.lobby?.(m.players, m.config);
        break;
      case 'start':
        this.on.start?.(m.config, m.names);
        break;
      case 'state':
        this.on.state?.(m.s);
        break;
      case 'events':
        this.on.events?.(m.e);
        break;
      case 'end':
        this.on.end?.(m.standings);
        break;
      case 'pong':
        break;
    }
  }

  private finish(reason: Parameters<SessionEvents['closed']>[0]) {
    if (this.closedFlag) return;
    this.closedFlag = true;
    clearInterval(this.tickTimer);
    clearInterval(this.pingTimer);
    this.t.close();
    this.on.closed?.(reason);
  }

  get closed() {
    return this.closedFlag;
  }
}
