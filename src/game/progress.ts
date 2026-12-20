// MURNI: progres lokal pemain. Kredit dari bermain, senjata dibeli dengan kredit, peti suplai gratis
// (tidak pernah dijual, maksimal sehari), kosmetik dari peti, pangkat dari kemenangan bareng teman.
// Tidak ada pembelian dengan uang sungguhan.
import {
  DEFAULT_LOADOUT, GEAR, WEAPONS, isGearId, isWeaponId, type GearId, type Loadout, type Rarity, type WeaponId,
} from '../data/balance';

// ---------------------------------------------------------------- kosmetik
export type CosmeticKind = 'tracer' | 'reticle';
export interface Cosmetic {
  id: string;
  kind: CosmeticKind;
  label: string;
  rarity: Rarity;
  /** Token warna (tanpa --c-). */
  token: string;
}

export const COSMETICS: Cosmetic[] = [
  { id: 'tracer-neon', kind: 'tracer', label: 'Jejak neon', rarity: 'biasa', token: 'accent' },
  { id: 'tracer-hijau', kind: 'tracer', label: 'Jejak hijau', rarity: 'biasa', token: 'success' },
  { id: 'tracer-biru', kind: 'tracer', label: 'Jejak biru', rarity: 'langka', token: 'rarity-langka' },
  { id: 'tracer-ungu', kind: 'tracer', label: 'Jejak ungu', rarity: 'epik', token: 'rarity-epik' },
  { id: 'tracer-emas', kind: 'tracer', label: 'Jejak emas', rarity: 'legenda', token: 'rarity-legenda' },
  { id: 'bidik-neon', kind: 'reticle', label: 'Bidikan neon', rarity: 'biasa', token: 'accent' },
  { id: 'bidik-hijau', kind: 'reticle', label: 'Bidikan hijau', rarity: 'biasa', token: 'success' },
  { id: 'bidik-biru', kind: 'reticle', label: 'Bidikan biru', rarity: 'langka', token: 'team-a' },
  { id: 'bidik-jingga', kind: 'reticle', label: 'Bidikan jingga', rarity: 'epik', token: 'team-b' },
  { id: 'bidik-emas', kind: 'reticle', label: 'Bidikan emas', rarity: 'legenda', token: 'rarity-legenda' },
];
export const cosmetic = (id: string) => COSMETICS.find((c) => c.id === id);
const DEFAULT_COSMETICS = ['tracer-neon', 'bidik-neon'];

// ---------------------------------------------------------------- pangkat
export const RANKS = [
  { min: 0, label: 'Rekrut' },
  { min: 5, label: 'Perunggu' },
  { min: 15, label: 'Perak' },
  { min: 30, label: 'Emas' },
  { min: 60, label: 'Neon' },
];
export function rankOf(wins: number) {
  let r = RANKS[0];
  for (const x of RANKS) if (wins >= x.min) r = x;
  const next = RANKS[RANKS.indexOf(r) + 1];
  return { label: r.label, next: next ? { label: next.label, need: next.min - wins } : null };
}

// ---------------------------------------------------------------- data
export interface Progress {
  credits: number;
  owned: WeaponId[];
  ownedGear: GearId[];
  loadout: Loadout;
  crates: number;
  /** Peti yang didapat hari ini (tanggal lokal YYYY-MM-DD) untuk batas harian. */
  cratesDay: string;
  cratesToday: number;
  cosmetics: string[];
  tracer: string;
  reticle: string;
  mpMatches: number;
  mpWins: number;
}

export const CRATES_PER_DAY = 10;
const FREE_WEAPONS = (Object.keys(WEAPONS) as WeaponId[]).filter((w) => WEAPONS[w].price === 0);
const FREE_GEAR = (Object.keys(GEAR) as GearId[]).filter((g) => GEAR[g].price === 0);

export const freshProgress = (): Progress => ({
  credits: 0,
  owned: [...FREE_WEAPONS],
  ownedGear: [...FREE_GEAR],
  loadout: { ...DEFAULT_LOADOUT },
  crates: 0,
  cratesDay: '',
  cratesToday: 0,
  cosmetics: [...DEFAULT_COSMETICS],
  tracer: 'tracer-neon',
  reticle: 'bidik-neon',
  mpMatches: 0,
  mpWins: 0,
});

const int = (v: unknown, lo: number, hi: number, d: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : d);

/** Validasi data mentah: nilai rusak diganti default; senjata gratis selalu dimiliki. */
export function parseProgress(raw: unknown): Progress {
  const p = freshProgress();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Partial<Progress>;
  p.credits = int(r.credits, 0, 1e9, 0);
  if (Array.isArray(r.owned)) p.owned = [...new Set([...FREE_WEAPONS, ...r.owned.filter(isWeaponId)])];
  if (Array.isArray(r.ownedGear)) p.ownedGear = [...new Set([...FREE_GEAR, ...r.ownedGear.filter(isGearId)])];
  const lo = (r.loadout ?? {}) as Partial<Loadout>;
  const own = (w: unknown): w is WeaponId => isWeaponId(w) && p.owned.includes(w);
  p.loadout = {
    primary: own(lo.primary) ? lo.primary : DEFAULT_LOADOUT.primary,
    secondary: own(lo.secondary) ? lo.secondary : DEFAULT_LOADOUT.secondary,
    gear: isGearId(lo.gear) && p.ownedGear.includes(lo.gear) ? lo.gear : DEFAULT_LOADOUT.gear,
  };
  if (p.loadout.primary === p.loadout.secondary) p.loadout.secondary = p.loadout.primary === 'pistol' ? 'smg' : 'pistol';
  p.crates = int(r.crates, 0, 1e6, 0);
  p.cratesDay = typeof r.cratesDay === 'string' ? r.cratesDay.slice(0, 10) : '';
  p.cratesToday = int(r.cratesToday, 0, CRATES_PER_DAY, 0);
  if (Array.isArray(r.cosmetics)) p.cosmetics = [...new Set([...DEFAULT_COSMETICS, ...r.cosmetics.filter((c) => typeof c === 'string' && !!cosmetic(c))])];
  p.tracer = typeof r.tracer === 'string' && p.cosmetics.includes(r.tracer) && cosmetic(r.tracer)?.kind === 'tracer' ? r.tracer : 'tracer-neon';
  p.reticle = typeof r.reticle === 'string' && p.cosmetics.includes(r.reticle) && cosmetic(r.reticle)?.kind === 'reticle' ? r.reticle : 'bidik-neon';
  p.mpMatches = int(r.mpMatches, 0, 1e7, 0);
  p.mpWins = int(r.mpWins, 0, p.mpMatches, 0);
  return p;
}

export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Tambah peti dengan batas harian. Mengembalikan jumlah yang benar-benar didapat. */
export function grantCrates(p: Progress, n: number, day = today()) {
  if (p.cratesDay !== day) {
    p.cratesDay = day;
    p.cratesToday = 0;
  }
  const got = Math.max(0, Math.min(n, CRATES_PER_DAY - p.cratesToday));
  p.cratesToday += got;
  p.crates += got;
  return got;
}

/** Kredit dari satu run solo (latihan tidak memberi apa-apa). */
export function creditsForRun(s: { kills: number; bosses: number; wave: number; practice: boolean }) {
  if (s.practice) return 0;
  return s.kills * 2 + s.bosses * 40 + Math.max(0, s.wave - 1) * 5;
}

/** Kredit dari satu pertandingan bareng teman. */
export const creditsForMatch = (tags: number, won: boolean) => 30 + tags * 10 + (won ? 50 : 0);

// ---------------------------------------------------------------- peti suplai
export const CRATE_ODDS: [Rarity, number][] = [['biasa', 0.5], ['langka', 0.3], ['epik', 0.15], ['legenda', 0.05]];
const DUPLICATE_CREDITS: Record<Rarity, number> = { biasa: 25, langka: 50, epik: 100, legenda: 250 };

export type CrateReward = { rarity: Rarity; cosmetic: Cosmetic | null; credits: number };

export function rollRarity(x: number): Rarity {
  let acc = 0;
  for (const [r, p] of CRATE_ODDS) if (x < (acc += p)) return r;
  return 'biasa';
}

/** Buka satu peti: kosmetik acak dari kelangkaan hasil undian; yang sudah dimiliki jadi kredit. */
export function openCrate(p: Progress, rnd: () => number = Math.random): CrateReward | null {
  if (p.crates <= 0) return null;
  p.crates--;
  const rarity = rollRarity(rnd());
  const pool = COSMETICS.filter((c) => c.rarity === rarity);
  const c = pool[Math.floor(rnd() * pool.length)] ?? null;
  if (c && !p.cosmetics.includes(c.id)) {
    p.cosmetics.push(c.id);
    return { rarity, cosmetic: c, credits: 0 };
  }
  const credits = DUPLICATE_CREDITS[rarity];
  p.credits += credits;
  return { rarity, cosmetic: null, credits };
}

// ---------------------------------------------------------------- gudang senjata
export function buyWeapon(p: Progress, w: WeaponId) {
  const price = WEAPONS[w].price;
  if (p.owned.includes(w) || p.credits < price) return false;
  p.credits -= price;
  p.owned.push(w);
  return true;
}

export function buyGear(p: Progress, g: GearId) {
  const price = GEAR[g].price;
  if (p.ownedGear.includes(g) || p.credits < price) return false;
  p.credits -= price;
  p.ownedGear.push(g);
  return true;
}

/** Pasang senjata di slot. Bila senjata itu sudah di slot lain, keduanya bertukar. */
export function equipWeapon(p: Progress, slot: 'primary' | 'secondary', w: WeaponId) {
  if (!p.owned.includes(w)) return false;
  const other = slot === 'primary' ? 'secondary' : 'primary';
  if (p.loadout[other] === w) p.loadout[other] = p.loadout[slot];
  p.loadout[slot] = w;
  return true;
}

export function equipGear(p: Progress, g: GearId) {
  if (!p.ownedGear.includes(g)) return false;
  p.loadout.gear = g;
  return true;
}

export function equipCosmetic(p: Progress, id: string) {
  const c = cosmetic(id);
  if (!c || !p.cosmetics.includes(id)) return false;
  if (c.kind === 'tracer') p.tracer = id;
  else p.reticle = id;
  return true;
}
