// Definisi musuh, boss dan power-up (rancangan dan nama KITAR sendiri).
export type EnemyKind = 'light' | 'shooter' | 'armored' | 'charger' | 'ambusher' | 'boss';

export interface EnemyDef {
  kind: EnemyKind;
  label: string;
  hp: number;
  speed: number; // m/detik
  radius: number; // bola tabrakan (m)
  eyeRadius: number; // titik lemah
  eyeMult: number; // pengali damage titik lemah
  bodyMult: number; // pengali damage badan (lapis baja < 1)
  score: number;
  contactDamage: number; // drone ringan / penyeruduk menabrak
  boltDamage: number;
  fireEverySec: [number, number]; // rentang acak
  preferredDist: number; // jarak berhenti (m)
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  light: {
    kind: 'light', label: 'Drone ringan', hp: 30, speed: 2.4, radius: 0.32, eyeRadius: 0.1, eyeMult: 2, bodyMult: 1,
    score: 100, contactDamage: 14, boltDamage: 0, fireEverySec: [0, 0], preferredDist: 0.9,
  },
  shooter: {
    kind: 'shooter', label: 'Drone penembak', hp: 55, speed: 1.6, radius: 0.42, eyeRadius: 0.13, eyeMult: 2, bodyMult: 1,
    score: 150, contactDamage: 0, boltDamage: 10, fireEverySec: [2.4, 3.6], preferredDist: 7.5,
  },
  armored: {
    kind: 'armored', label: 'Drone lapis baja', hp: 150, speed: 0.9, radius: 0.55, eyeRadius: 0.14, eyeMult: 2.5, bodyMult: 0.5,
    score: 300, contactDamage: 0, boltDamage: 18, fireEverySec: [3.8, 4.8], preferredDist: 4.5,
  },
  // melayang di kejauhan, ancang-ancang, lalu menyeruduk lurus
  charger: {
    kind: 'charger', label: 'Drone penyeruduk', hp: 45, speed: 7, radius: 0.36, eyeRadius: 0.12, eyeMult: 2, bodyMult: 1,
    score: 200, contactDamage: 26, boltDamage: 0, fireEverySec: [2.5, 4], preferredDist: 9,
  },
  // muncul dari belakang, mengitari cepat dan menembak beruntun
  ambusher: {
    kind: 'ambusher', label: 'Drone penyergap', hp: 70, speed: 2.6, radius: 0.4, eyeRadius: 0.12, eyeMult: 2, bodyMult: 1,
    score: 250, contactDamage: 0, boltDamage: 7, fireEverySec: [2.6, 3.4], preferredDist: 6,
  },
  boss: {
    kind: 'boss', label: 'Induk drone', hp: 700, speed: 0.7, radius: 1.25, eyeRadius: 0.3, eyeMult: 2, bodyMult: 1,
    score: 2000, contactDamage: 0, boltDamage: 9, fireEverySec: [3.2, 4.2], preferredDist: 10,
  },
};

export const BOLT = { speed: 5.5, radius: 0.16, hitDist: 0.6 };
export const BOSS_EVERY = 5;

// ---------------------------------------------------------------- boss
export type BossId = 'penjaga' | 'hujan' | 'pelontar' | 'kembar' | 'bayangan' | 'pemecah' | 'seruduk';

export interface BossDef {
  id: BossId;
  label: string;
  hint: string;
  /** Pengali HP dasar boss. */
  hpMult: number;
  /** Pengali ukuran model. */
  scale: number;
}

export const BOSSES: Record<BossId, BossDef> = {
  penjaga: { id: 'penjaga', label: 'Penjaga', hint: 'Tembakan beruntun dan memanggil drone', hpMult: 1, scale: 1 },
  hujan: { id: 'hujan', label: 'Hujan Baja', hint: 'Menyebar peluru lebar. Tembak yang mengarah padamu', hpMult: 0.95, scale: 1 },
  pelontar: { id: 'pelontar', label: 'Pelontar', hint: 'Melontar bom lambat. Tembak bomnya sebelum sampai', hpMult: 1, scale: 1.05 },
  kembar: { id: 'kembar', label: 'Kembar', hint: 'Dua boss sekaligus', hpMult: 0.6, scale: 0.7 },
  bayangan: { id: 'bayangan', label: 'Bayangan', hint: 'Menghilang lalu muncul di arah lain', hpMult: 0.85, scale: 0.9 },
  pemecah: { id: 'pemecah', label: 'Pemecah', hint: 'Pecah jadi tiga saat tumbang', hpMult: 0.8, scale: 1 },
  seruduk: { id: 'seruduk', label: 'Penyeruduk Raksasa', hint: 'Menyeruduk ke arahmu. Bidik matanya saat menerjang', hpMult: 0.9, scale: 0.95 },
};
export const BOSS_IDS = Object.keys(BOSSES) as BossId[];

// ---------------------------------------------------------------- power-up (dipilih setelah boss tumbang)
export type PowerId = 'tambal' | 'kejut' | 'mata' | 'sahabat' | 'tembus' | 'serpih' | 'peti';

export interface PowerDef {
  id: PowerId;
  label: string;
  /** Penjelasan per level (I, II, III). */
  levels: [string, string, string];
}

export const POWERS: Record<PowerId, PowerDef> = {
  tambal: { id: 'tambal', label: 'Tambal', levels: ['Darah maksimum +25, pulih penuh', 'Darah maksimum +50, pulih penuh', 'Darah maksimum +75, pulih penuh'] },
  kejut: { id: 'kejut', label: 'Kejut', levels: ['Tiap kena ke-6 membuat drone lumpuh', 'Tiap kena ke-4 membuat drone lumpuh', 'Tiap kena ke-3 membuat drone lumpuh'] },
  mata: { id: 'mata', label: 'Mata Tajam', levels: ['Damage titik lemah ×1,5', 'Damage titik lemah ×2', 'Damage titik lemah ×2,5'] },
  sahabat: { id: 'sahabat', label: 'Sahabat', levels: ['Drone pembantu ikut menembak', 'Drone pembantu menembak lebih cepat', 'Drone pembantu menembak paling cepat'] },
  tembus: { id: 'tembus', label: 'Tembus', levels: ['Peluru menembus 1 drone', 'Peluru menembus 2 drone', 'Peluru menembus 3 drone'] },
  serpih: { id: 'serpih', label: 'Serpih', levels: ['Drone yang hancur meledak kecil', 'Ledakan serpih lebih besar', 'Ledakan serpih paling besar'] },
  peti: { id: 'peti', label: 'Peti Suplai', levels: ['Dapat 1 peti suplai dan granat penuh', 'Dapat 1 peti suplai dan granat penuh', 'Dapat 2 peti suplai dan granat penuh'] },
};
export const POWER_IDS = Object.keys(POWERS) as PowerId[];
export const MAX_POWER_LEVEL = 3;

/** MURNI: tiga pilihan power-up acak yang belum level maksimum. */
export function offerPowers(levels: Partial<Record<PowerId, number>>, r: () => number, n = 3): PowerId[] {
  const open = POWER_IDS.filter((p) => (levels[p] ?? 0) < MAX_POWER_LEVEL);
  const out: PowerId[] = [];
  while (out.length < n && open.length) out.push(open.splice(Math.floor(r() * open.length), 1)[0]);
  return out;
}
