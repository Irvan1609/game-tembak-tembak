import { describe, expect, it } from 'vitest';
import { coverVerticalFov } from '../../src/ar/fov';
import { enemyCount, makeWave } from '../../src/game/waves';
import { rng } from '../../src/game/rng';
import { Arsenal } from '../../src/game/weapons';

describe('coverVerticalFov', () => {
  it('video portrait yang pas dengan layar: FOV vertikal = FOV sisi panjang', () => {
    expect(coverVerticalFov({ screenW: 720, screenH: 1280, videoW: 720, videoH: 1280, longSideFovDeg: 65 })).toBeCloseTo(65, 5);
  });
  it('layar lebih tinggi dari video: video dipotong kiri-kanan, FOV vertikal tetap', () => {
    const f = coverVerticalFov({ screenW: 390, screenH: 844, videoW: 720, videoH: 1280, longSideFovDeg: 65 });
    expect(f).toBeCloseTo(65, 5);
  });
  it('layar lebih lebar dari video: video dipotong atas-bawah, FOV vertikal mengecil', () => {
    const f = coverVerticalFov({ screenW: 1000, screenH: 1000, videoW: 720, videoH: 1280, longSideFovDeg: 65 });
    expect(f).toBeLessThan(65);
    expect(f).toBeGreaterThan(30);
  });
  it('tanpa video: 70°', () => {
    expect(coverVerticalFov({ screenW: 390, screenH: 844, videoW: null, videoH: null, longSideFovDeg: 65 })).toBe(70);
  });
});

describe('makeWave', () => {
  it('jumlah musuh naik tiap gelombang', () => {
    for (let n = 1; n < 20; n++) if (n % 5 && (n + 1) % 5) expect(enemyCount(n + 1)).toBeGreaterThan(enemyCount(n));
  });
  it('gelombang 1 hanya drone ringan, di depan pemain (±60°)', () => {
    const w = makeWave(1, rng(1));
    expect(w.spawns.every((s) => s.kind === 'light')).toBe(true);
    expect(w.spawns.every((s) => Math.abs(s.yaw) <= Math.PI / 3 + 1e-9)).toBe(true);
  });
  it('gelombang 2 punya penembak, 4 punya lapis baja', () => {
    for (let seed = 0; seed < 20; seed++) {
      expect(makeWave(2, rng(seed)).spawns.some((s) => s.kind === 'shooter')).toBe(true);
      expect(makeWave(4, rng(seed)).spawns.some((s) => s.kind === 'armored')).toBe(true);
    }
  });
  it('gelombang 5 dan 10 adalah boss, tepat satu boss', () => {
    for (const n of [5, 10]) {
      const w = makeWave(n, rng(n));
      expect(w.boss).toBe(true);
      expect(w.spawns.filter((s) => s.kind === 'boss')).toHaveLength(1);
    }
    expect(makeWave(10, rng(1)).bossLevel).toBe(2);
  });
  it('spawn tidak di lantai dan tidak terlalu dekat', () => {
    for (let n = 1; n <= 15; n++) for (const s of makeWave(n, rng(n)).spawns) {
      expect(s.pitch).toBeGreaterThanOrEqual(-8 * Math.PI / 180 - 1e-9);
      expect(s.dist).toBeGreaterThanOrEqual(11);
    }
  });
});

describe('Arsenal', () => {
  it('pistol: semi, magasin 12, tidak menembak saat ditahan', () => {
    const a = new Arsenal({ primary: 'pistol', secondary: 'smg', gear: 'frag' });
    expect(a.tryFire(0, true)).toBe('shot');
    expect(a.tryFire(1000, false)).toBe('semi-held');
    expect(a.tryFire(100, true)).toBe('cooldown');
    expect(a.cur.mag).toBe(11);
  });
  it('SMG menembak terus saat ditahan, sesuai laju', () => {
    const a = new Arsenal({ primary: 'pistol', secondary: 'smg', gear: 'frag' });
    a.select('smg');
    let shots = 0;
    for (let t = 0; t < 1000; t += 16) if (a.tryFire(t, t === 0) === 'shot') shots++;
    expect(shots).toBeGreaterThanOrEqual(11);
    expect(shots).toBeLessThanOrEqual(13);
  });
  it('kosong -> reload -> penuh', () => {
    const a = new Arsenal({ primary: 'pistol', secondary: 'rocket', gear: 'frag' });
    expect(a.select('smg')).toBe(false); // tidak dibawa
    expect(a.select('rocket')).toBe(true);
    for (let i = 0; i < 3; i++) expect(a.tryFire(i * 2000, true)).toBe('shot');
    expect(a.tryFire(9000, true)).toBe('empty');
    expect(a.reload(9000)).toBe(true);
    expect(a.tryFire(9100, true)).toBe('reloading');
    expect(a.reloadProgress(10100)).toBeCloseTo(0.5, 1);
    expect(a.tick(11300)).toBe(true);
    expect(a.cur.mag).toBe(3);
  });
  it('ganti senjata membatalkan reload', () => {
    const a = new Arsenal({ primary: 'pistol', secondary: 'smg', gear: 'frag' });
    a.tryFire(0, true);
    a.reload(10);
    a.select('smg');
    a.select('pistol');
    expect(a.isReloading(20)).toBe(false);
    expect(a.cur.mag).toBe(11);
  });
});
