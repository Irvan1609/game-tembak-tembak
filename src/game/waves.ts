// MURNI: nomor gelombang -> daftar spawn. Boss setiap BOSS_EVERY gelombang.
import { BOSS_EVERY, type EnemyKind } from './defs';
import type { Rng } from './rng';

export interface Spawn {
  kind: EnemyKind;
  atMs: number; // waktu muncul sejak gelombang mulai
  yaw: number; // rad, 0 = depan hasil kalibrasi
  pitch: number; // rad
  dist: number; // m
}

export interface WaveDef {
  n: number;
  boss: boolean;
  bossLevel: number; // 1, 2, 3...
  spawns: Spawn[];
  maxAlive: number;
}

const DEG = Math.PI / 180;

export function enemyCount(n: number) {
  return 3 + Math.floor(1.5 * n);
}

/** Sebaran arah muncul: gelombang awal hanya di depan, selanjutnya penuh 360°. */
export function yawSpread(n: number) {
  if (n <= 1) return 60 * DEG;
  if (n === 2) return 110 * DEG;
  if (n === 3) return 160 * DEG;
  return Math.PI; // ±180°
}

export function makeWave(n: number, r: Rng): WaveDef {
  const boss = n % BOSS_EVERY === 0;
  const bossLevel = Math.floor(n / BOSS_EVERY);
  const spawns: Spawn[] = [];
  const spread = yawSpread(n);
  const place = (kind: EnemyKind, atMs: number): Spawn => ({
    kind,
    atMs,
    yaw: (r() * 2 - 1) * spread,
    pitch: (-8 + r() * 40) * DEG,
    dist: kind === 'boss' ? 14 : 11 + r() * 5,
  });

  if (boss) {
    spawns.push({ ...place('boss', 600), yaw: (r() * 2 - 1) * Math.min(spread, 40 * DEG), pitch: 12 * DEG });
    const escorts = 2 + (bossLevel - 1) * 2;
    for (let i = 0; i < escorts; i++) spawns.push(place('light', 2500 + i * 1400));
    return { n, boss, bossLevel, spawns, maxAlive: 8 };
  }

  const total = enemyCount(n);
  const shooterShare = n >= 2 ? Math.min(0.4, 0.15 + 0.05 * n) : 0;
  const armoredShare = n >= 4 ? Math.min(0.2, 0.05 + 0.02 * n) : 0;
  const gap = Math.max(380, 1300 - n * 70);
  for (let i = 0; i < total; i++) {
    const x = r();
    const kind: EnemyKind = x < armoredShare ? 'armored' : x < armoredShare + shooterShare ? 'shooter' : 'light';
    spawns.push(place(kind, 400 + i * gap + r() * gap * 0.5));
  }
  // jaminan variasi: gelombang 2+ punya minimal satu penembak, 4+ minimal satu lapis baja
  if (n >= 2 && !spawns.some((s) => s.kind === 'shooter')) spawns[1].kind = 'shooter';
  if (n >= 4 && !spawns.some((s) => s.kind === 'armored')) spawns[2].kind = 'armored';
  return { n, boss, bossLevel, spawns, maxAlive: Math.min(4 + n, 12) };
}

/** HP boss naik per kemunculan. */
export function bossHp(base: number, level: number) {
  return base + (level - 1) * 400;
}
