// Definisi musuh (rancangan sendiri, nama sementara sampai /replica-brand).
export type EnemyKind = 'light' | 'shooter' | 'armored' | 'boss';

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
  contactDamage: number; // drone ringan menabrak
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
  boss: {
    kind: 'boss', label: 'Induk drone', hp: 700, speed: 0.7, radius: 1.25, eyeRadius: 0.3, eyeMult: 2, bodyMult: 1,
    score: 2000, contactDamage: 0, boltDamage: 9, fireEverySec: [3.2, 4.2], preferredDist: 10,
  },
};

export const BOLT = { speed: 5.5, radius: 0.16, hitDist: 0.6 };
export const BOSS_EVERY = 5;
