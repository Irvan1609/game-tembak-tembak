// F03 Ganti senjata saat bermain: dua slot (utama + cadangan) dan granat
import { test, expect, startRun, game } from './fixtures';
import type { Page } from '@playwright/test';

/** Status isi ulang pistol dari game (bukan dari label, yang hanya terlihat 1 detik). */
const pistolReloadStarted = (page: Page) =>
  page.evaluate(() => {
    const a = (window as any).__app.debug.game.arsenal;
    return a.state.pistol.reloadStart > 0;
  });
const shots = (page: Page) => page.evaluate(() => (window as any).__app.debug.game.stats.shots as number);

// tombol: "<slot> <nama senjata> <kelas>, amunisi …"
const SMG = /^1 \S+ SMG/, PISTOL = /^2 \S+ Pistol/;

test.describe('F03 ganti senjata', () => {
  test('F03-H1 ketuk ikon senjata mengganti senjata aktif', async ({ page }) => {
    await startRun(page);
    const group = page.getByRole('group', { name: 'Senjata' });
    await expect(group.getByRole('button', { name: SMG })).toHaveAttribute('aria-pressed', 'true');
    await group.getByRole('button', { name: PISTOL }).tap();
    await expect(group.getByRole('button', { name: PISTOL })).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { name: SMG })).toHaveAttribute('aria-pressed', 'false');
    expect((await game(page)).weapon).toBe('pistol');
    await group.getByRole('button', { name: SMG }).tap();
    expect((await game(page)).weapon).toBe('smg');
    // granat: tombol G dengan sisa lemparan
    await expect(group.getByRole('button', { name: /^G Granat ledak, sisa 3/ })).toBeVisible();
  });

  test('F03-E1 @desktop tombol 1/2, Q, R dan G', async ({ page }) => {
    await startRun(page);
    await page.keyboard.press('2');
    expect((await game(page)).weapon).toBe('pistol');
    await page.keyboard.press('q');
    expect((await game(page)).weapon).toBe('smg');
    await page.keyboard.press('1');
    expect((await game(page)).weapon).toBe('smg');
    await page.keyboard.press('2');
    await page.waitForTimeout(3500);
    await page.keyboard.press('Space'); // satu tembakan
    await expect.poll(() => shots(page)).toBe(1);
    await page.keyboard.press('r');
    await expect.poll(() => pistolReloadStarted(page)).toBe(true);
    await page.keyboard.press('g');
    await expect.poll(() => page.evaluate(() => (window as any).__app.debug.game.gearLeft)).toBe(2);
  });

  test('F03-E2 ganti senjata saat mengisi ulang', async ({ page }) => {
    await startRun(page);
    await page.waitForTimeout(3500);
    const group = page.getByRole('group', { name: 'Senjata' });
    await group.getByRole('button', { name: PISTOL }).tap();
    await page.getByRole('button', { name: 'Tembak' }).tap();
    await expect.poll(() => shots(page)).toBe(1);
    await page.evaluate(() => (window as any).__app.debug.game.reload());
    await expect.poll(() => pistolReloadStarted(page)).toBe(true);
    await group.getByRole('button', { name: SMG }).tap();
    // SMG langsung siap dipakai, tidak menunggu isi ulang pistol
    const shots0 = await shots(page);
    await page.evaluate(() => (window as any).__app.debug.game.setTrigger(true));
    await page.waitForTimeout(250);
    await page.evaluate(() => (window as any).__app.debug.game.setTrigger(false));
    expect(await shots(page)).toBeGreaterThan(shots0);
  });

  test('F03-E3 roket masih terbang saat ganti senjata: tetap meledak, tanpa error', async ({ page }) => {
    await startRun(page, { loadout: { primary: 'rocket', secondary: 'pistol', gear: 'frag' } });
    await page.waitForTimeout(3500);
    const group = page.getByRole('group', { name: 'Senjata' });
    await expect(group.getByRole('button', { name: /^1 \S+ Roket/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Tembak' }).tap();
    await expect.poll(() => game(page).then((g) => g.rockets)).toBeGreaterThan(0);
    await group.getByRole('button', { name: PISTOL }).tap();
    await expect.poll(() => game(page).then((g) => g.rockets), { timeout: 8000 }).toBe(0);
  });

  test('F03-E4 senapan tabur (banyak butir) dan burst tiga peluru', async ({ page }) => {
    await startRun(page, { loadout: { primary: 'gada', secondary: 'trisula', gear: 'smoke' } });
    await page.waitForTimeout(3500);
    await page.getByRole('button', { name: 'Tembak' }).tap();
    await expect.poll(() => shots(page)).toBe(1);
    await page.keyboard.press('2');
    await page.getByRole('button', { name: 'Tembak' }).tap();
    // satu ketukan, tiga peluru
    await expect.poll(() => page.evaluate(() => (window as any).__app.debug.game.arsenal.state.trisula.mag)).toBe(
      await page.evaluate(() => (window as any).__app.debug.game.arsenal.def.magazine - 3),
    );
  });
});
