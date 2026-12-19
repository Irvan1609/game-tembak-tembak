// Pesan jaringan mode bareng teman. Topologi bintang: semua klien bicara ke host,
// host yang memutuskan damage, tag, respawn dan akhir pertandingan.
import type { WeaponClass } from '../data/balance';
import type { ColorSig } from './color-sig';

export const PROTOCOL_VERSION = 2; // 2: arah kompas
export const MAX_PLAYERS = 6;

export interface LobbyPlayer {
  id: string;
  name: string;
  sig: ColorSig | null;
  ready: boolean; // pendeteksi orang sudah dimuat
  compass: boolean; // HP ini mengirim arah kompas
  host: boolean;
}

export interface MatchConfig {
  tagsToWin: number;
  durationMs: number;
}

export interface PlayerSnap {
  id: string;
  hp: number;
  shield: number;
  tags: number;
  downs: number;
  alive: boolean;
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
  | { kind: 'hit'; by: string; target: string; dmg: number; weapon: WeaponClass; head: boolean; shieldBroke: boolean }
  | { kind: 'tag'; by: string; target: string; weapon: WeaponClass }
  | { kind: 'respawn'; id: string }
  | { kind: 'go' }
  | { kind: 'left'; id: string };

export interface Standing {
  id: string;
  name: string;
  tags: number;
  downs: number;
}

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; sig: ColorSig | null }
  | { t: 'profile'; name: string; sig: ColorSig | null }
  | { t: 'ready'; ready: boolean; compass: boolean }
  | { t: 'heading'; h: number | null }
  | { t: 'hit'; target: string; weapon: WeaponClass; head: boolean }
  | { t: 'ping' };

export type RejectReason = 'full' | 'started' | 'version';

export type HostMsg =
  | { t: 'welcome'; you: string }
  | { t: 'reject'; reason: RejectReason }
  | { t: 'lobby'; players: LobbyPlayer[]; config: MatchConfig }
  | { t: 'start'; config: MatchConfig; names: Record<string, string> }
  | { t: 'state'; s: MatchSnap }
  | { t: 'events'; e: MatchEvent[] }
  | { t: 'end'; standings: Standing[] }
  | { t: 'pong' };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const WEAPON_IDS = new Set(['pistol', 'smg', 'rocket']);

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
    case 'heading':
      if (raw.h === null) return { t: 'heading', h: null };
      if (typeof raw.h !== 'number' || !Number.isFinite(raw.h)) return null;
      return { t: 'heading', h: ((raw.h % 360) + 360) % 360 };
    case 'hit':
      if (typeof raw.target !== 'string' || !WEAPON_IDS.has(raw.weapon as string)) return null;
      return { t: 'hit', target: raw.target, weapon: raw.weapon as WeaponClass, head: raw.head === true };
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
