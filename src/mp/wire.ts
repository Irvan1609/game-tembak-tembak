// MURNI: format ringkas pesan pertandingan dari host, supaya hemat kuota data seluler.
//  - pemain disebut dengan nomor urut (0–5), bukan id koneksi 36 karakter;
//  - tiap pesan hanya memuat pemain yang datanya berubah; data lengkap tiap KEYFRAME_MS;
//  - hitung mundur (sisa waktu, respawn, perlindungan) dikirim sekali saat dimulai, lalu dihitung
//    sendiri di tiap HP;
//  - kejadian (kena, tumbang, respawn) dan perubahan darah ikut di pesan yang sama.
import { GEAR_IDS, WEAPON_IDS, type GearId } from '../data/balance';
import type { Arm, MatchEvent, MatchPhase, MatchSnap, PlayerSnap } from './protocol';

export const KEYFRAME_MS = 5000;
/** Perubahan arah kompas lebih kecil dari ini tidak dikirim ulang. */
export const HEADING_STEP = 3;
/** Tenggat yang bergeser kurang dari ini dianggap sama (jam host tidak persis per milidetik). */
const DEADLINE_SLACK_MS = 150;

const PHASES: MatchPhase[] = ['countdown', 'playing', 'ended'];
const ARMS: Arm[] = [...WEAPON_IDS, 'frag'];
const GEARS: GearId[] = GEAR_IDS;

/** [nomor, darah, perisai, tag, tumbang, respawn (desidetik, -1 = keluar/satu nyawa), perlindungan (ds), arah (derajat, -1 = tidak ada)] */
export type Row = [number, number, number, number, number, number, number, number];
export type EvTuple =
  | [0, number, number, number, number, 0 | 1, 0 | 1] // kena: oleh, target, dmg, senjata, kepala, perisai pecah
  | [1, number, number, number] // tumbang: oleh, target, senjata
  | [2, number] // respawn
  | [3] // mulai
  | [4, number] // keluar room
  | [5, number, number]; // granat: oleh, jenis

export interface DeltaMsg {
  t: 'd';
  /** 1 = data lengkap */
  k?: 1;
  ph?: number;
  /** hitung mundur awal (ds) */
  st?: number;
  /** sisa waktu (ds) */
  rm?: number;
  r?: Row[];
  e?: EvTuple[];
}

const ds = (ms: number) => Math.round(ms / 100);

interface Sent { hp: number; sh: number; tags: number; downs: number; respAt: number; protAt: number; hd: number; out: boolean }

export class SnapEncoder {
  private idx: Map<string, number>;
  private sent = new Map<number, Sent>();
  private phase: MatchPhase | null = null;
  private lastKey = -Infinity;

  constructor(readonly roster: string[]) {
    this.idx = new Map(roster.map((id, i) => [id, i]));
  }

  private i(id: string) {
    return this.idx.get(id) ?? -1;
  }

  /** null = tidak ada yang perlu dikirim. */
  encode(s: MatchSnap, events: MatchEvent[], now: number, forceKey = false): DeltaMsg | null {
    const key = forceKey || now - this.lastKey >= KEYFRAME_MS;
    const m: DeltaMsg = { t: 'd' };
    if (key) {
      m.k = 1;
      this.lastKey = now;
    }
    if (key || s.phase !== this.phase) {
      m.ph = PHASES.indexOf(s.phase);
      m.st = ds(s.startsInMs);
      m.rm = ds(s.remainingMs);
      this.phase = s.phase;
    }
    const rows: Row[] = [];
    for (const p of s.players) {
      const i = this.i(p.id);
      if (i < 0) continue;
      const hd = p.heading === null ? -1 : Math.round(p.heading) % 360;
      const cur: Sent = {
        hp: p.hp, sh: p.shield, tags: p.tags, downs: p.downs,
        respAt: p.respawnInMs ? now + p.respawnInMs : 0, protAt: p.protectedMs ? now + p.protectedMs : 0, hd, out: p.out,
      };
      const prev = this.sent.get(i);
      const moved = (a: number, b: number) => (a === 0) !== (b === 0) || Math.abs(a - b) > DEADLINE_SLACK_MS;
      const turned = !prev || (prev.hd < 0) !== (hd < 0) || Math.abs(((hd - prev.hd + 540) % 360) - 180) >= HEADING_STEP;
      const changed = !prev || prev.out !== cur.out || prev.hp !== cur.hp || prev.sh !== cur.sh || prev.tags !== cur.tags || prev.downs !== cur.downs ||
        moved(prev.respAt, cur.respAt) || moved(prev.protAt, cur.protAt) || turned;
      if (!key && !changed) continue;
      // arah yang belum bergeser cukup jauh tetap memakai nilai lama, supaya tidak menumpuk selisih kecil
      if (prev && !turned) cur.hd = prev.hd;
      this.sent.set(i, cur);
      rows.push([i, cur.hp, cur.sh, cur.tags, cur.downs, p.out ? -1 : ds(p.respawnInMs), ds(p.protectedMs), cur.hd]);
    }
    if (rows.length) m.r = rows;
    if (events.length) m.e = events.map((e) => this.ev(e));
    return key || rows.length || events.length || m.ph !== undefined ? m : null;
  }

  private ev(e: MatchEvent): EvTuple {
    switch (e.kind) {
      case 'hit': return [0, this.i(e.by), this.i(e.target), e.dmg, ARMS.indexOf(e.weapon), e.head ? 1 : 0, e.shieldBroke ? 1 : 0];
      case 'tag': return [1, this.i(e.by), this.i(e.target), ARMS.indexOf(e.weapon)];
      case 'respawn': return [2, this.i(e.id)];
      case 'go': return [3];
      case 'left': return [4, this.i(e.id)];
      case 'gear': return [5, this.i(e.by), GEARS.indexOf(e.gear)];
    }
  }
}

interface Held { hp: number; shield: number; tags: number; downs: number; respAt: number; protAt: number; heading: number | null; out: boolean }

export class SnapDecoder {
  private rows = new Map<number, Held>();
  private phase: MatchPhase = 'countdown';
  private startAt = 0;
  private remAt = 0;
  private remFixed = 0;

  constructor(readonly roster: string[]) {}

  apply(m: DeltaMsg, now: number): { snap: MatchSnap; events: MatchEvent[] } {
    if (m.ph !== undefined) {
      this.phase = PHASES[m.ph] ?? this.phase;
      if (m.st !== undefined) this.startAt = now + m.st * 100;
      if (m.rm !== undefined) {
        this.remFixed = m.rm * 100;
        this.remAt = now + m.rm * 100;
      }
    }
    for (const r of m.r ?? []) {
      const [i, hp, shield, tags, downs, resp, prot, hd] = r;
      if (!this.roster[i]) continue;
      this.rows.set(i, { hp, shield, tags, downs, respAt: resp > 0 ? now + resp * 100 : 0, protAt: prot ? now + prot * 100 : 0, heading: hd < 0 ? null : hd, out: resp < 0 });
    }
    const events: MatchEvent[] = [];
    for (const e of m.e ?? []) {
      const id = (i: number) => this.roster[i] ?? '';
      const w = (i: number) => ARMS[i] ?? 'pistol';
      switch (e[0]) {
        case 0: events.push({ kind: 'hit', by: id(e[1]), target: id(e[2]), dmg: e[3], weapon: w(e[4]), head: e[5] === 1, shieldBroke: e[6] === 1 }); break;
        case 1: events.push({ kind: 'tag', by: id(e[1]), target: id(e[2]), weapon: w(e[3]) }); break;
        case 2: events.push({ kind: 'respawn', id: id(e[1]) }); break;
        case 3: events.push({ kind: 'go' }); break;
        case 4: events.push({ kind: 'left', id: id(e[1]) }); this.rows.delete(e[1]); break;
        case 5: if (GEARS[e[2]]) events.push({ kind: 'gear', by: id(e[1]), gear: GEARS[e[2]] }); break;
      }
    }
    return { snap: this.snapshot(now), events };
  }

  /** Snapshot dengan hitung mundur yang sudah berjalan sejak pesan terakhir. */
  snapshot(now: number): MatchSnap {
    const players: PlayerSnap[] = [...this.rows].map(([i, p]) => ({
      id: this.roster[i],
      hp: p.hp,
      shield: p.shield,
      tags: p.tags,
      downs: p.downs,
      // tetap tumbang sampai host mengirim respawn (darah penuh, tanpa tenggat), walau hitung mundur lokal habis
      alive: p.respAt === 0 && !p.out,
      out: p.out,
      respawnInMs: p.respAt ? Math.max(0, p.respAt - now) : 0,
      protectedMs: p.protAt ? Math.max(0, p.protAt - now) : 0,
      heading: p.heading,
    }));
    return {
      phase: this.phase,
      startsInMs: Math.max(0, this.startAt - now),
      remainingMs: this.phase === 'playing' ? Math.max(0, this.remAt - now) : this.remFixed,
      players,
    };
  }
}
