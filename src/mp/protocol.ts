// Pesan jaringan mode bareng teman. Topologi bintang: semua klien bicara ke host,
// host yang memutuskan damage, tag, respawn dan akhir pertandingan.
import { isGearId, isWeaponId, type GearId, type WeaponId } from '../data/balance';
import type { ColorSig } from './color-sig';

// 2: arah kompas, 3: pesan pertandingan ringkas (wire.ts), 4: 12 senjata, granat, tim, satu nyawa, senjata setara
export const PROTOCOL_VERSION = 4;
export const MAX_PLAYERS = 6;

/** Tim: 0 = Biru, 1 = Jingga. Di mode bebas (FFA) diabaikan. */
export type Team = 0 | 1;
export const TEAM_LABEL: Record<Team, string> = { 0: 'Tim Biru', 1: 'Tim Jingga' };

/** Senjata atau granat yang memberi damage antar pemain. */
export type Arm = WeaponId | 'frag';
export const isArm = (v: unknown): v is Arm => v === 'frag' || isWeaponId(v);

export interface LobbyPlayer {
  id: string;
  name: string;
  sig: ColorSig | null;
  ready: boolean; // pendeteksi orang sudah dimuat
  compass: boolean; // HP ini mengirim arah kompas
  host: boolean;
  team: Team;
}

export type MatchMode = 'ffa' | 'teams';

export interface MatchConfig {
  tagsToWin: number;
  durationMs: number;
  /** Bebas (tiap orang sendiri) atau dua tim. */
  mode: MatchMode;
  /** Satu nyawa: yang tumbang keluar sampai pertandingan selesai; yang terakhir bertahan menang. */
  life: boolean;
  /** Senjata setara: semua memakai senjata dasar, peningkatan dari Gudang senjata tidak berlaku. */
  even: boolean;
}

export interface PlayerSnap {
  id: string;
  hp: number;
  shield: number;
  tags: number;
  downs: number;
  alive: boolean;
  /** Satu nyawa: sudah tumbang dan tidak kembali lagi. */
  out: boolean;
  respawnInMs: number;
  protectedMs: number;
  /** Arah kompas kamera pemain (derajat), null bila tidak ada kompas. */
  heading: number | null;
}

export type MatchPhase = 'countdown' | 'playing' | 'ended';

export interface MatchSnap {
  phase: MatchPhase;
  startsInMs: number;
  remainingMs: number;
  players: PlayerSnap[];
}

export type MatchEvent =
  | { kind: 'hit'; by: string; target: string; dmg: number; weapon: Arm; head: boolean; shieldBroke: boolean }
  | { kind: 'tag'; by: string; target: string; weapon: Arm }
  | { kind: 'respawn'; id: string }
  | { kind: 'go' }
  | { kind: 'left'; id: string }
  /** Granat dilempar: kilat dan asap terlihat di layar semua orang. */
  | { kind: 'gear'; by: string; gear: GearId };

export interface Standing {
  id: string;
  name: string;
  tags: number;
  downs: number;
  team: Team;
  /** Satu nyawa: masih bertahan saat pertandingan selesai. */
  survived: boolean;
}

export interface MatchResult {
  standings: Standing[];
  /** Mode tim: tim pemenang (null = seri). */
  winTeam: Team | null;
  /** Mode tim: total tag tiap tim. */
  teamTags: [number, number];
}

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; sig: ColorSig | null }
  | { t: 'profile'; name: string; sig: ColorSig | null }
  | { t: 'ready'; ready: boolean; compass: boolean }
  | { t: 'team'; team: Team }
  | { t: 'heading'; h: number | null }
  | { t: 'hit'; target: string; weapon: WeaponId; head: boolean }
  | { t: 'gear'; gear: GearId; target: string | null }
  | { t: 'ping' };

export type RejectReason = 'full' | 'started' | 'version';

export type HostMsg =
  | { t: 'welcome'; you: string }
  | { t: 'reject'; reason: RejectReason }
  | { t: 'lobby'; players: LobbyPlayer[]; config: MatchConfig }
  | { t: 'start'; config: MatchConfig; names: Record<string, string>; roster: string[]; teams: Team[] }
  | ({ t: 'end' } & MatchResult)
  | { t: 'pong' };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

/** Pesan dari jaringan tidak dipercaya: bentuknya dicek sebelum dipakai. */
export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (!isObj(raw) || typeof raw.t !== 'string') return null;
  switch (raw.t) {
    case 'hello':
    case 'profile':
      if (typeof raw.name !== 'string') return null;
      if (raw.t === 'profile') return { t: 'profile', name: cleanName(raw.name), sig: parseSig(raw.sig) };
      if (typeof raw.v !== 'number') return null;
      return { t: 'hello', v: raw.v, name: cleanName(raw.name), sig: parseSig(raw.sig) };
    case 'ready':
      return { t: 'ready', ready: raw.ready === true, compass: raw.compass === true };
    case 'team':
      if (raw.team !== 0 && raw.team !== 1) return null;
      return { t: 'team', team: raw.team };
    case 'heading':
      if (raw.h === null) return { t: 'heading', h: null };
      if (typeof raw.h !== 'number' || !Number.isFinite(raw.h)) return null;
      return { t: 'heading', h: ((raw.h % 360) + 360) % 360 };
    case 'hit':
      if (typeof raw.target !== 'string' || !isWeaponId(raw.weapon)) return null;
      return { t: 'hit', target: raw.target, weapon: raw.weapon, head: raw.head === true };
    case 'gear':
      if (!isGearId(raw.gear) || (raw.target !== null && typeof raw.target !== 'string')) return null;
      return { t: 'gear', gear: raw.gear, target: raw.target };
    case 'ping':
      return { t: 'ping' };
  }
  return null;
}

export function parseSig(v: unknown): ColorSig | null {
  if (!isObj(v)) return null;
  const { L, a, b } = v;
  if (![L, a, b].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return { L: clamp(L as number, 0, 100), a: clamp(a as number, -128, 128), b: clamp(b as number, -128, 128) };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function cleanName(s: string) {
  // tanpa karakter kontrol, maksimal 14 karakter yang terlihat
  const t = [...s.replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, 14).join('');
  return t || 'Pemain';
}
