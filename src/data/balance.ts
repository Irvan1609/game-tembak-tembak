// Angka rancangan sendiri (replica/architecture.md). Disetel saat playtest.
// Nama senjata, perlengkapan dan kelangkaan buatan KITAR sendiri.

/** Kelas menentukan bidikan, suara, kilatan dan toleransi bidik; senjata dalam satu kelas beda angka. */
export type WeaponClass = 'pistol' | 'smg' | 'rifle' | 'marksman' | 'shotgun' | 'lmg' | 'rocket';
export type Rarity = 'biasa' | 'langka' | 'epik' | 'legenda';

export interface WeaponDef {
  id: string;
  cls: WeaponClass;
  label: string;
  rarity: Rarity;
  /** Harga di gudang senjata (kredit). 0 = gratis sejak awal. */
  price: number;
  fireMode: 'semi' | 'auto' | 'burst' | 'projectile';
  damage: number; // per peluru (shotgun: per butir)
  pellets?: number; // shotgun
  burst?: number; // jumlah peluru per tekan (burst)
  burstGapMs?: number;
  fireRate: number; // tembakan (atau burst) per detik
  magazine: number;
  reloadMs: number;
  spreadDeg: number;
  aimSpreadDeg: number;
  aimZoom: number;
  /** Hentakan bidikan (px) per tembakan. */
  recoil: number;
  projectileSpeed?: number;
  splashRadius?: number;
  splashDamage?: number;
  /** Damage ke pemain lain di mode bareng teman (per tembakan yang kena; shotgun: seluruh tembakan). */
  pvp: { body: number; head: number };
}

const gun = (d: WeaponDef) => d;

export const WEAPONS = {
  // --- pistol
  pistol: gun({
    id: 'pistol', cls: 'pistol', label: 'Sengat', rarity: 'biasa', price: 0, fireMode: 'semi',
    damage: 25, fireRate: 4, magazine: 12, reloadMs: 1000, spreadDeg: 0.5, aimSpreadDeg: 0.2, aimZoom: 1.3, recoil: 6,
    pvp: { body: 20, head: 30 },
  }),
  badak: gun({
    id: 'badak', cls: 'pistol', label: 'Badak', rarity: 'langka', price: 300, fireMode: 'semi',
    damage: 45, fireRate: 2.2, magazine: 7, reloadMs: 1300, spreadDeg: 0.4, aimSpreadDeg: 0.15, aimZoom: 1.35, recoil: 9,
    pvp: { body: 32, head: 48 },
  }),
  riam: gun({
    id: 'riam', cls: 'pistol', label: 'Riam', rarity: 'langka', price: 450, fireMode: 'auto',
    damage: 8, fireRate: 13, magazine: 24, reloadMs: 1200, spreadDeg: 3.5, aimSpreadDeg: 2, aimZoom: 1.15, recoil: 3,
    pvp: { body: 6, head: 9 },
  }),
  // --- SMG
  smg: gun({
    id: 'smg', cls: 'smg', label: 'Tawon', rarity: 'biasa', price: 0, fireMode: 'auto',
    damage: 9, fireRate: 12, magazine: 40, reloadMs: 1600, spreadDeg: 3, aimSpreadDeg: 1.5, aimZoom: 1.2, recoil: 3,
    pvp: { body: 7, head: 10 },
  }),
  walet: gun({
    id: 'walet', cls: 'smg', label: 'Walet', rarity: 'epik', price: 650, fireMode: 'auto',
    damage: 8, fireRate: 15, magazine: 34, reloadMs: 1450, spreadDeg: 3.4, aimSpreadDeg: 1.6, aimZoom: 1.2, recoil: 3,
    pvp: { body: 6, head: 9 },
  }),
  // --- senapan
  elang: gun({
    id: 'elang', cls: 'rifle', label: 'Elang', rarity: 'langka', price: 700, fireMode: 'auto',
    damage: 14, fireRate: 9, magazine: 30, reloadMs: 1800, spreadDeg: 2, aimSpreadDeg: 0.7, aimZoom: 1.45, recoil: 4,
    pvp: { body: 11, head: 16 },
  }),
  trisula: gun({
    id: 'trisula', cls: 'rifle', label: 'Trisula', rarity: 'epik', price: 900, fireMode: 'burst',
    damage: 19, burst: 3, burstGapMs: 70, fireRate: 2.6, magazine: 21, reloadMs: 1800,
    spreadDeg: 1.4, aimSpreadDeg: 0.5, aimZoom: 1.45, recoil: 5,
    pvp: { body: 13, head: 19 },
  }),
  // --- jarak jauh
  tombak: gun({
    id: 'tombak', cls: 'marksman', label: 'Tombak', rarity: 'epik', price: 1200, fireMode: 'semi',
    damage: 55, fireRate: 2.2, magazine: 8, reloadMs: 2000, spreadDeg: 1.2, aimSpreadDeg: 0.1, aimZoom: 2, recoil: 10,
    pvp: { body: 40, head: 60 },
  }),
  rajawali: gun({
    id: 'rajawali', cls: 'marksman', label: 'Rajawali', rarity: 'legenda', price: 2400, fireMode: 'semi',
    damage: 95, fireRate: 1, magazine: 4, reloadMs: 2400, spreadDeg: 3, aimSpreadDeg: 0, aimZoom: 3, recoil: 14,
    pvp: { body: 70, head: 105 },
  }),
  // --- shotgun
  gada: gun({
    id: 'gada', cls: 'shotgun', label: 'Gada', rarity: 'epik', price: 1000, fireMode: 'semi',
    damage: 11, pellets: 8, fireRate: 1.3, magazine: 5, reloadMs: 2200, spreadDeg: 6, aimSpreadDeg: 4.5, aimZoom: 1.15, recoil: 12,
    pvp: { body: 45, head: 55 },
  }),
  // --- senapan mesin
  banteng: gun({
    id: 'banteng', cls: 'lmg', label: 'Banteng', rarity: 'legenda', price: 2000, fireMode: 'auto',
    damage: 10, fireRate: 13, magazine: 60, reloadMs: 3200, spreadDeg: 3.6, aimSpreadDeg: 2, aimZoom: 1.25, recoil: 3,
    pvp: { body: 8, head: 11 },
  }),
  // --- roket
  rocket: gun({
    id: 'rocket', cls: 'rocket', label: 'Meteor', rarity: 'legenda', price: 0, fireMode: 'projectile',
    damage: 120, fireRate: 0.8, magazine: 3, reloadMs: 2200, spreadDeg: 0, aimSpreadDeg: 0, aimZoom: 1.5, recoil: 10,
    projectileSpeed: 18, splashRadius: 2.5, splashDamage: 80,
    pvp: { body: 60, head: 60 },
  }),
} satisfies Record<string, WeaponDef>;

export type WeaponId = keyof typeof WEAPONS;
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
export const isWeaponId = (v: unknown): v is WeaponId => typeof v === 'string' && Object.hasOwn(WEAPONS, v);
export const weapon = (id: WeaponId): WeaponDef => WEAPONS[id];

export const CLASS_LABEL: Record<WeaponClass, string> = {
  pistol: 'Pistol', smg: 'SMG', rifle: 'Senapan', marksman: 'Runduk', shotgun: 'Shotgun', lmg: 'Senapan mesin', rocket: 'Roket',
};
export const RARITY_LABEL: Record<Rarity, string> = { biasa: 'Biasa', langka: 'Langka', epik: 'Epik', legenda: 'Legenda' };

/** Dua senjata dibawa: utama dan cadangan. Ganti dengan satu ketuk. */
export interface Loadout {
  primary: WeaponId;
  secondary: WeaponId;
  gear: GearId;
}
export const DEFAULT_LOADOUT: Loadout = { primary: 'smg', secondary: 'pistol', gear: 'frag' };
/** "Senjata setara" dari host: semua pemain memakai ini. */
export const EVEN_LOADOUT: Loadout = DEFAULT_LOADOUT;

// ---------------------------------------------------------------- perlengkapan (granat)
export type GearId = 'frag' | 'flash' | 'smoke';
export interface GearDef {
  id: GearId;
  label: string;
  hint: string;
  price: number;
  perGame: number;
  cooldownMs: number;
  /** Solo: radius (m) dan damage area di titik bidik. */
  radius: number;
  damage: number;
  /** Lama efek (ms): lumpuh untuk kilat, kabut untuk asap. */
  effectMs: number;
  /** Damage ke pemain di mode bareng teman (ledak saja). */
  pvp: number;
}
export const GEAR: Record<GearId, GearDef> = {
  frag: { id: 'frag', label: 'Granat ledak', hint: 'Ledakan area di titik bidik', price: 0, perGame: 3, cooldownMs: 1200, radius: 3, damage: 110, effectMs: 0, pvp: 55 },
  flash: { id: 'flash', label: 'Granat kilat', hint: 'Layar semua orang memutih, drone lumpuh', price: 400, perGame: 3, cooldownMs: 1200, radius: 6, damage: 0, effectMs: 2600, pvp: 0 },
  smoke: { id: 'smoke', label: 'Granat asap', hint: 'Kabut: musuh sulit membidikmu', price: 400, perGame: 3, cooldownMs: 1200, radius: 5, damage: 0, effectMs: 7000, pvp: 0 },
};
export const GEAR_IDS = Object.keys(GEAR) as GearId[];
export const isGearId = (v: unknown): v is GearId => typeof v === 'string' && Object.hasOwn(GEAR, v);

/** Perisai menyerap damage lebih dulu, lalu pulih setelah jeda tanpa terkena. */
export const PLAYER = {
  maxHp: 100,
  maxShield: 50,
  shieldRegenDelayMs: 4500,
  shieldRegenPerSec: 10,
};
