// F02 Satu run Solo: gelombang -> boss -> ... -> kalah
import { test, expect, startRun, state, game, startBot, stopBot, jumpToWave, killPlayer } from './fixtures';

test.describe('F02 satu run', () => {
  test('F02-H1 gelombang 1 dibersihkan, gelombang 2 dimulai, skor naik', async ({ page }) => {
    await startRun(page);
    await expect(page.getByText('Bersiap')).toBeVisible();
    await startBot(page);
    await expect.poll(() => game(page).then((g) => g.wave), { timeout: 60_000 }).toBe(2);
    const g = await game(page);
    expect(g.kills).toBeGreaterThan(0);
    expect(g.score).toBeGreaterThan(0);
    await expect(page.getByRole('meter', { name: /Darah/ })).toBeVisible();
    await stopBot(page);
  });

  test('F02-E1 drone di belakang pemain ditunjukkan panah tepi', async ({ page }) => {
    await startRun(page);
    await expect.poll(() => game(page).then((g) => g.alive), { timeout: 15_000 }).toBeGreaterThan(0);
    // balik badan 180 derajat: semua drone kini di belakang
    await page.evaluate(() => { const w = window as any; w.__aim.yaw = Math.PI; });
    await page.waitForTimeout(400);
    const visibleArrows = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.edge-arrow')].filter((a) => a.style.opacity === '1').length);
    expect(visibleArrows).toBeGreaterThan(0);
  });

  test('F02-E2 pindah tab menjeda permainan otomatis', async ({ page, axe }) => {
    await startRun(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => state(page)).toBe('paused');
    await expect(page.getByRole('heading', { name: 'Jeda' })).toBeVisible();
    await axe('S08 jeda');
    const t0 = await page.evaluate(() => (window as any).__app.debug.game.time);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as any).__app.debug.game.time)).toBe(t0);
  });

  test('F02-E3 kalibrasi ulang dari menu jeda', async ({ page }) => {
    await startRun(page);
    await page.evaluate(() => { (window as any).__aim.yaw = 1.2; });
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Jeda' }).click();
    await page.getByRole('button', { name: 'Jadikan arah ini depan' }).click();
    await expect.poll(() => state(page)).toBe('playing');
    await page.waitForTimeout(300);
    const yaw = await page.evaluate(() => (window as any).__app.debug.orientation.yaw);
    expect(Math.abs(yaw)).toBeLessThan(0.05);
  });

  test('F02-E4 boss di gelombang 5: banner, bar darah boss, hadiah saat kalah', async ({ page, axe }) => {
    await startRun(page);
    await jumpToWave(page, 5);
    await expect(page.getByText(/^Boss: /)).toBeVisible();
    await expect.poll(() => game(page).then((g) => g.bossAlive), { timeout: 20_000 }).toBe(true);
    await expect(page.getByRole('meter', { name: /Darah .+/ }).filter({ hasNotText: '' }).first()).toBeVisible();
    await axe('S06 boss');
    await startBot(page);
    await expect(page.getByText('Boss tumbang')).toBeVisible({ timeout: 90_000 });
    await stopBot(page);
    // hadiah boss: perisai penuh disebut di banner, dan pilih satu dari tiga power-up
    await expect(page.getByText(/perisai penuh/)).toBeVisible();
    const pick = page.getByRole('dialog', { name: 'Pilih power-up' });
    await expect(pick).toBeVisible();
    await expect(pick.getByRole('button')).toHaveCount(3);
    await axe('S06b pilih power-up');
    await expect(pick.getByRole('button').first()).toHaveAccessibleName(/^1 \S.* Level I /);
    const first = (await pick.locator('.power__name').first().textContent())!;
    await pick.getByRole('button').first().click();
    await expect(pick).toBeHidden();
    // level I dari power-up yang dipilih diumumkan
    await expect(page.getByText(`${first} I`, { exact: true })).toBeVisible();
    await expect.poll(() => game(page).then((g) => g.wave), { timeout: 30_000 }).toBe(6);
  });

  test('F02-E5 kalah: layar hasil dengan statistik, skor tersimpan', async ({ page, axe }) => {
    await startRun(page);
    await startBot(page);
    await expect.poll(() => game(page).then((g) => g.kills), { timeout: 40_000 }).toBeGreaterThan(0);
    await stopBot(page);
    await killPlayer(page);
    await expect(page.getByRole('heading', { name: 'Pertahananmu jebol' })).toBeVisible();
    await expect(page.getByText('Rekor baru!')).toBeVisible();
    await expect(page.getByText('Drone hancur')).toBeVisible();
    await axe('S09 hasil');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kitar/save') || '{}'));
    expect(saved.bestScores?.length).toBe(1);
  });

  test('F02-E6 layar diputar ke lanskap tetap bisa dimainkan', async ({ page }) => {
    await startRun(page);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(300);
    await expect(page.getByRole('button', { name: 'Tembak' })).toBeInViewport();
    await expect(page.getByRole('group', { name: 'Senjata' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  });
});
