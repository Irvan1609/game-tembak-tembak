// Sesi room: satu kelas untuk host maupun klien. Host juga pemain; pesannya ke diri sendiri
// lewat jalur lokal, jadi layar host dan klien memakai kode yang sama.
import { Match, DEFAULT_CONFIG } from './match';
import {
  MAX_PLAYERS, PROTOCOL_VERSION, parseClientMsg, type ClientMsg, type HostMsg, type LobbyPlayer, type MatchConfig,
  type MatchEvent, type MatchResult, type MatchSnap, type RejectReason, type Team,
} from './protocol';
import { newRoomCode } from './room-code';
import { TransportFailure, type Transport, type TransportFactory } from './transport';
import type { ColorSig } from './color-sig';
import type { GearId, WeaponId } from '../data/balance';
import { SnapDecoder, SnapEncoder, type DeltaMsg } from './wire';

export interface Profile {
  name: string;
  sig: ColorSig | null;
}

export interface SessionEvents {
  lobby(players: LobbyPlayer[], config: MatchConfig): void;
  start(config: MatchConfig, names: Record<string, string>, teams: Record<string, Team>): void;
  state(s: MatchSnap): void;
  events(e: MatchEvent[]): void;
  end(result: MatchResult): void;
  closed(reason: 'host-left' | 'network' | 'rejected-full' | 'rejected-started' | 'rejected-version' | 'left'): void;
}

const TICK_MS = 100;
/** Perubahan kecil (perisai pulih, arah kompas) dikumpulkan dan dikirim paling sering sekali per jeda ini. */
const STATE_EVERY_MS = 500;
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
  private encoder: SnapEncoder | null = null;
  private decoder: SnapDecoder | null = null;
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
      this.players.set(this.selfId, { id: this.selfId, name: profile.name, sig: profile.sig, ready: false, compass: false, host: true, team: 0 });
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
  reportHit(target: string, weapon: WeaponId, head: boolean) {
    this.toHost({ t: 'hit', target, weapon, head });
  }
  /** Lempar granat; target = orang di bidikan (hanya dipakai granat ledak). */
  throwGear(gear: GearId, target: string | null) {
    this.toHost({ t: 'gear', gear, target });
  }
  /** Pindah tim (di lobby, mode tim). */
  setTeam(team: Team) {
    this.toHost({ t: 'team', team });
  }

  /** Host: ubah aturan pertandingan berikutnya. */
  setConfig(c: Partial<MatchConfig>) {
    if (this.role !== 'host' || this.match) return;
    this.config = { ...this.config, ...c };
    if (c.mode === 'teams') this.balanceTeams();
    this.broadcastLobby();
  }

  /** Tim yang lebih sedikit anggotanya (pemain baru masuk ke sana). */
  private smallerTeam(except?: string): Team {
    const n = [0, 0];
    for (const p of this.players.values()) if (p.id !== except) n[p.team]++;
    return n[1] < n[0] ? 1 : 0;
  }
  /** Saat mode tim dipilih: kalau semua di satu tim, bagi rata berselang-seling. */
  private balanceTeams() {
    const ps = [...this.players.values()];
    if (ps.length > 1 && ps.every((p) => p.team === ps[0].team)) ps.forEach((p, i) => (p.team = (i % 2) as Team));
  }

  /** Host: bisa mulai bila minimal 2 pemain, semua sudah siap, dan (mode tim) kedua tim terisi. */
  canStart() {
    const ps = [...this.players.values()];
    const teamsOk = this.config.mode !== 'teams' || new Set(ps.map((p) => p.team)).size === 2;
    return this.role === 'host' && !this.match && ps.length >= 2 && ps.every((p) => p.ready) && teamsOk;
  }

  start() {
    if (!this.canStart()) return false;
    const ps = [...this.players.values()];
    this.match = new Match(ps, this.config, performance.now());
    this.lastState = 0;
    const roster = ps.map((p) => p.id);
    this.encoder = new SnapEncoder(roster);
    this.broadcast({ t: 'start', config: this.config, names: Object.fromEntries(ps.map((p) => [p.id, p.name])), roster, teams: ps.map((p) => p.team) });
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
  private broadcast(m: HostMsg | DeltaMsg) {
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
        this.players.set(from, { id: from, name: m.name, sig: m.sig, ready: false, compass: false, host: false, team: this.smallerTeam(from) });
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
      case 'team': {
        const p = this.players.get(from);
        if (p && !this.match && p.team !== m.team) {
          p.team = m.team;
          this.broadcastLobby();
        }
        break;
      }
      case 'gear': {
        if (!this.match || !this.players.has(from)) return;
        const ev = this.match.applyGear(from, m.gear, m.target, performance.now());
        if (ev?.length) this.pushState(ev);
        break;
      }
      case 'hit': {
        if (!this.match || !this.players.has(from)) return;
        const ev = this.match.applyHit(from, m.target, m.weapon, m.head, performance.now());
        if (ev?.length) this.pushState(ev);
        break;
      }
      case 'heading':
        this.match?.setHeading(from, m.h);
        break;
      case 'ping':
        // saat bertanding, pesan pertandingan sudah jadi tanda host masih ada
        if (from !== this.selfId && !this.match) this.t.send(from, { t: 'pong' } satisfies HostMsg);
        break;
    }
  }

  private dropPlayer(id: string) {
    this.lastSeen.delete(id);
    if (!this.players.delete(id)) return;
    if (this.match) {
      this.pushState(this.match.remove(id), true);
    } else this.broadcastLobby();
  }

  private hostTick() {
    const now = performance.now();
    for (const [id, seen] of this.lastSeen) if (now - seen > SILENCE_MS) this.dropPlayer(id);
    if (!this.match) return;
    this.pushState(this.match.tick(now));
  }

  /** Kirim kejadian sekarang juga; perubahan lain dikumpulkan sampai STATE_EVERY_MS. */
  private pushState(events: MatchEvent[], force = false) {
    const m = this.match, enc = this.encoder;
    if (!m || !enc) return;
    const now = performance.now();
    const ended = m.phase === 'ended';
    if (events.length || force || ended || now - this.lastState >= STATE_EVERY_MS) {
      const msg = enc.encode(m.snapshot(now), events, now, ended);
      if (msg) {
        this.lastState = now;
        this.broadcast(msg);
      }
    }
    if (m.phase === 'ended') {
      this.match = null;
      this.broadcast({ t: 'end', ...m.result() });
      this.broadcastLobby();
    }
  }

  // ------------------------------------------------------------------ klien (dan host untuk dirinya)
  private fromHost(m: HostMsg | DeltaMsg) {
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
        this.decoder = new SnapDecoder(m.roster);
        this.on.start?.(m.config, m.names, Object.fromEntries(m.roster.map((id, i) => [id, m.teams?.[i] ?? 0])));
        break;
      case 'd': {
        if (!this.decoder) break;
        const { snap, events } = this.decoder.apply(m, performance.now());
        if (events.length) this.on.events?.(events);
        this.on.state?.(snap);
        break;
      }
      case 'end':
        this.on.end?.({ standings: m.standings, winTeam: m.winTeam ?? null, teamTags: m.teamTags ?? [0, 0] });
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
