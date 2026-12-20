// Fixture bersama: penjaga error konsol/5xx, pemindai aksesibilitas, mock izin & sensor,
// dan pembantu untuk menggerakkan game lewat window.__app (hook debug yang sudah ada).
import { test as base, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export type CameraMode = 'ok' | 'denied' | 'deny-once';
export type MotionMode = 'granted' | 'denied' | 'none';

type Opts = { camera: CameraMode; motion: MotionMode; savedState: string | null };
type Fx = { guard: { errors: string[] }; axe: (label: string) => Promise<void> };

export const test = base.extend<Opts & Fx>({
  camera: ['ok', { option: true }],
  motion: ['granted', { option: true }],
  savedState: [null, { option: true }],

  page: async ({ page, camera, motion, savedState }, use) => {
    await page.addInitScript(
      ({ camera, motion, savedState }) => {
        const w = window as unknown as Record<string, unknown>;
        if (savedState !== null && !sessionStorage.getItem('__seeded')) {
          localStorage.setItem('kitar/save', savedState);
          sessionStorage.setItem('__seeded', '1');
        }
        // kamera
        if (navigator.mediaDevices && camera !== 'ok') {
          const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          let calls = 0;
          navigator.mediaDevices.getUserMedia = async (c?: MediaStreamConstraints) => {
            calls++;
            if (camera === 'denied' || (camera === 'deny-once' && calls === 1)) throw new DOMException('Permission denied', 'NotAllowedError');
            return real(c);
          };
        }
        // sensor gerak sintetis: HP tegak; arah dikendalikan window.__aim (radian)
        w.__aim = { yaw: 0, pitch: 0 };
        const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
        if (DOE) DOE.requestPermission = async () => (motion === 'denied' ? 'denied' : 'granted');
        if (motion === 'granted') {
          setInterval(() => {
            const a = w.__aim as { yaw: number; pitch: number };
            window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: (a.yaw * 180) / Math.PI, beta: 90 + (a.pitch * 180) / Math.PI, gamma: 0 }));
          }, 16);
        }
      },
      { camera, motion, savedState },
    );
    await use(page);
  },

  guard: [
    async ({ page }, use) => {
      const g = { errors: [] as string[] };
      page.on('console', (m) => { if (m.type() === 'error') g.errors.push(`console: ${m.text()}`); });
      page.on('pageerror', (e) => g.errors.push(`pageerror: ${e.message}`));
      page.on('response', (r) => { if (r.status() >= 500) g.errors.push(`${r.status()} ${r.url()}`); });
      await use(g);
      expect(g.errors, 'tidak boleh ada error konsol / 5xx').toEqual([]);
    },
    { auto: true },
  ],

  axe: async ({ page }, use) => {
    await use(async (label: string) => {
      // tunggu animasi masuk (fade) selesai, supaya kontras diukur pada warna akhirnya
      await page.waitForFunction(() =>
        document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const v = r.violations.map((x) => `${x.id} (${x.impact}): ${x.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
      expect(v, `axe: ${label}`).toEqual([]);
    });
  },
});
export { expect };

// ---------------------------------------------------------------- alur

/** S01 → S02 → S03 → S05. Mengembalikan setelah game berjalan. */
export async function startRun(
  page: Page,
  opts: { noCamera?: boolean; practice?: boolean; loadout?: { primary: string; secondary: string; gear: string } } = {},
) {
  await page.goto('/game/');
  if (opts.loadout) await page.evaluate((l) => { (window as any).__app.save.progress.loadout = l; }, opts.loadout);
  await page.getByRole('button', { name: opts.practice ? 'Latihan' : 'Main', exact: true }).click();
  await page.getByRole('button', { name: 'Izinkan' }).click();
  if (opts.noCamera) await page.getByRole('button', { name: /Main tanpa kamera/ }).click();
  else {
    // tanpa sensor, layar izin menampilkan "Lanjut" (mode seret) sebelum kalibrasi
    await page.getByRole('button', { name: /^(Mulai|Lanjut)$/ }).first().waitFor();
    const lanjut = page.getByRole('button', { name: 'Lanjut', exact: true });
    if (await lanjut.isVisible()) await lanjut.click();
  }
  await page.getByRole('button', { name: 'Mulai' }).click();
  await expect.poll(() => state(page)).toBe('playing');
}

export const state = (page: Page) => page.evaluate(() => (window as any).__app.debug.state as string);

export const game = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__app.debug.game;
    return {
      wave: g.waveN as number, score: g.stats.score as number, kills: g.stats.kills as number,
      hp: g.hp as number, shield: g.shield as number, alive: g.enemies.length as number,
      weapon: g.activeWeapon as string, paused: g.isPaused as boolean,
      bossAlive: g.enemies.some((e: any) => e.def.kind === 'boss') as boolean,
      rockets: g.rockets.length as number,
    };
  });

/** Bot pembidik: arahkan sensor sintetis ke drone terdekat dan tembak. */
export async function startBot(page: Page) {
  await page.evaluate(() => {
    const w = window as any, g = w.__app.debug.game;
    w.__bot = setInterval(() => {
      let t = null, best = 1e9;
      for (const e of g.enemies) if (!e.dead && e.age > 0.6) { const d = e.pos.length(); if (d < best) { best = d; t = e.pos; } }
      for (const b of g.bolts) { const d = b.pos.length(); if (d < 3.5 && d < best) { best = d; t = b.pos; } }
      if (!t) { g.setTrigger(false); return; }
      const yaw = Math.atan2(-t.x, -t.z), pitch = Math.atan2(t.y, Math.hypot(t.x, t.z)), a = w.__aim;
      let dy = yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      a.yaw += Math.max(-0.07, Math.min(0.07, dy));
      a.pitch += Math.max(-0.07, Math.min(0.07, pitch - a.pitch));
      const close = Math.abs(dy) < 0.05 && Math.abs(pitch - a.pitch) < 0.05;
      w.__tap = !w.__tap;
      g.setTrigger(close && (g.activeWeapon === 'smg' || w.__tap));
    }, 16);
  });
}
export const stopBot = (page: Page) => page.evaluate(() => { const w = window as any; clearInterval(w.__bot); w.__app.debug.game.setTrigger(false); });

/** Hook uji: lompat ke gelombang n (dunia dibersihkan dulu). */
export const jumpToWave = (page: Page, n: number) =>
  page.evaluate((n) => {
    const g = (window as any).__app.debug.game;
    for (const e of [...g.enemies]) g.removeEnemy(e);
    g.enemies = [];
    g.wave = null; g.waveN = n - 1; g.intermissionUntil = 0;
  }, n);

/** Hook uji: kalah sekarang. */
export const killPlayer = (page: Page) => page.evaluate(() => { const g = (window as any).__app.debug.game; g.shield = 0; g.hurt(10_000); });
