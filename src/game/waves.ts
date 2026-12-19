// MURNI: nomor gelombang -> daftar spawn. Boss setiap BOSS_EVERY gelombang, urutan boss diacak per run.
// Setelah semua boss pernah muncul, gelombang "overcharge": drone lebih tebal dan lebih cepat.
import { BOSS_EVERY, BOSS_IDS, type BossId, type EnemyKind } from './defs';
import type { Rng } from './rng';

export interface Spawn {
  kind: EnemyKind;
  atMs: number; // waktu muncul sejak gelombang mulai
  yaw: number; // rad, 0 = depan hasil kalibrasi
  pitch: number; // rad
  dist: number; // m
  /** Hanya untuk kind 'boss'. */
  boss?: BossId;
}

export interface WaveDef {
  n: number;
  boss: boolean;
  bossLevel: number; // 1, 2, 3...
  bossId?: BossId;
  /** 0 = biasa; 1, 2, ... = tingkat overcharge (setelah semua boss pernah muncul). */
  overcharge: number;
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

/** Urutan boss satu run: tiap boss sekali, diacak (Fisher-Yates dengan rng run). */
export function shuffleBosses(r: Rng): BossId[] {
  const a = [...BOSS_IDS];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Gelombang terakhir yang masih punya boss "baru"; sesudahnya overcharge. */
export const lastBossWave = (order: BossId[]) => order.length * BOSS_EVERY;

export function overchargeLevel(n: number, order: BossId[]) {
  const last = lastBossWave(order);
  return n > last ? Math.ceil((n - last) / BOSS_EVERY) : 0;
}

export function makeWave(n: number, r: Rng, order: BossId[] = BOSS_IDS): WaveDef {
  const boss = n % BOSS_EVERY === 0;
  const bossLevel = Math.floor(n / BOSS_EVERY);
  const overcharge = overchargeLevel(n, order);
  const spawns: Spawn[] = [];
  const spread = yawSpread(n);
  const place = (kind: EnemyKind, atMs: number): Spawn => ({
    kind,
    atMs,
    yaw: kind === 'ambusher' ? Math.PI + (r() * 2 - 1) * 50 * DEG : (r() * 2 - 1) * spread, // penyergap muncul dari belakang
    pitch: (-8 + r() * 40) * DEG,
    dist: kind === 'boss' ? 14 : 11 + r() * 5,
  });

  if (boss) {
    const bossId = bossLevel <= order.length ? order[bossLevel - 1] : order[Math.floor(r() * order.length)];
    const main = { ...place('boss', 600), yaw: (r() * 2 - 1) * Math.min(spread, 40 * DEG), pitch: 12 * DEG, boss: bossId };
    spawns.push(main);
    if (bossId === 'kembar') spawns.push({ ...main, atMs: 900, yaw: main.yaw + (main.yaw > 0 ? -50 : 50) * DEG });
    const escorts = 2 + Math.min(4, (bossLevel - 1)) * 2;
    for (let i = 0; i < escorts; i++) spawns.push(place(i % 3 === 2 && n >= 10 ? 'charger' : 'light', 2500 + i * 1400));
    return { n, boss, bossLevel, bossId, overcharge, spawns, maxAlive: 9 };
  }

  const total = enemyCount(n) + overcharge * 2;
  const shooterShare = n >= 2 ? Math.min(0.32, 0.12 + 0.04 * n) : 0;
  const armoredShare = n >= 4 ? Math.min(0.16, 0.04 + 0.015 * n) : 0;
  const chargerShare = n >= 3 ? Math.min(0.15, 0.04 + 0.015 * n) : 0;
  const ambusherShare = n >= 6 ? Math.min(0.14, 0.03 + 0.012 * n) : 0;
  const gap = Math.max(340, 1300 - n * 70 - overcharge * 60);
  for (let i = 0; i < total; i++) {
    const x = r();
    let acc = 0;
    const pick = (share: number) => x < (acc += share);
    const kind: EnemyKind = pick(armoredShare) ? 'armored' : pick(shooterShare) ? 'shooter' : pick(chargerShare) ? 'charger' : pick(ambusherShare) ? 'ambusher' : 'light';
    // dari gelombang 2: drone sering datang berpasangan (jarak waktu sangat dekat)
    const pair = n >= 2 && i % 2 === 1;
    spawns.push(place(kind, 400 + i * gap + (pair ? -gap * 0.8 : r() * gap * 0.2)));
  }
  spawns.sort((a, b) => a.atMs - b.atMs);
  // jaminan variasi
  if (n >= 2 && !spawns.some((s) => s.kind === 'shooter')) spawns[1].kind = 'shooter';
  if (n >= 4 && !spawns.some((s) => s.kind === 'armored')) spawns[2].kind = 'armored';
  if (n >= 3 && !spawns.some((s) => s.kind === 'charger')) spawns[spawns.length - 1].kind = 'charger';
  if (n >= 6 && !spawns.some((s) => s.kind === 'ambusher')) {
    const s = spawns[spawns.length - 2];
    s.kind = 'ambusher';
    s.yaw = Math.PI + (r() * 2 - 1) * 50 * DEG;
  }
  return { n, boss, bossLevel, overcharge, spawns, maxAlive: Math.min(4 + n, 12 + overcharge) };
}

/** HP boss naik per kemunculan. */
export function bossHp(base: number, level: number) {
  return base + (level - 1) * 400;
}

/** Pengali HP/kecepatan drone biasa di gelombang overcharge. */
export const overchargeMult = (lvl: number) => ({ hp: 1 + lvl * 0.25, speed: 1 + Math.min(0.5, lvl * 0.08) });
