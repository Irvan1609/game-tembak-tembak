// Angka awal rancangan sendiri (replica/architecture.md). Disetel saat playtest.
export type WeaponClass = 'pistol' | 'smg' | 'rocket';

export interface WeaponDef {
  id: WeaponClass;
  label: string;
  fireMode: 'semi' | 'auto' | 'projectile';
  damage: number;
  fireRate: number; // tembakan per detik
  magazine: number;
  reloadMs: number;
  spreadDeg: number;
  aimSpreadDeg: number;
  aimZoom: number;
  projectileSpeed?: number;
  splashRadius?: number;
  splashDamage?: number;
}

export const WEAPONS: Record<WeaponClass, WeaponDef> = {
  pistol: {
    id: 'pistol', label: 'Pistol', fireMode: 'semi',
    damage: 25, fireRate: 4, magazine: 12, reloadMs: 1000,
    spreadDeg: 0.5, aimSpreadDeg: 0.2, aimZoom: 1.3,
  },
  smg: {
    id: 'smg', label: 'SMG', fireMode: 'auto',
    damage: 9, fireRate: 12, magazine: 40, reloadMs: 1600,
    spreadDeg: 3, aimSpreadDeg: 1.5, aimZoom: 1.2,
  },
  rocket: {
    id: 'rocket', label: 'Roket', fireMode: 'projectile',
    damage: 120, fireRate: 0.8, magazine: 3, reloadMs: 2200,
    spreadDeg: 0, aimSpreadDeg: 0, aimZoom: 1.5,
    projectileSpeed: 18, splashRadius: 2.5, splashDamage: 80,
  },
};

export const WEAPON_ORDER: WeaponClass[] = ['pistol', 'smg', 'rocket'];

/** Perisai menyerap damage lebih dulu, lalu pulih setelah jeda tanpa terkena. */
export const PLAYER = {
  maxHp: 100,
  maxShield: 50,
  shieldRegenDelayMs: 3000,
  shieldRegenPerSec: 12,
};
