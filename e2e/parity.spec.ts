// P01–P05: gudang senjata, loker dan peti suplai, latihan, granat, power-up lewat keyboard.
import { test, expect, startRun, game, killPlayer, jumpToWave } from './fixtures';
import type { Page } from '@playwright/test';

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kitar/save') || '{}').progress);
const setProgress = (page: Page, patch: Record<string, unknown>) =>
  page.evaluate((p) => Object.assign((window as any).__app.save.progress, p), patch);

test('P01-H1 gudang senjata: beli senjata dengan kredit, pasang ke slot 2, dipakai saat main', async ({ page, axe }) => {
  await page.goto('/game/');
  await setProgress(page, { credits: 1000 });
  await page.getByRole('button', { name: 'Gudang senjata' }).click();
  await expect(page.getByRole('heading', { name: 'Gudang senjata' })).toBeVisible();
  await axe('S12 gudang senjata');
  // terlalu mahal: tombol mati
  await expect(page.getByRole('button', { name: /^Beli Rajawali/ })).toBeDisabled();
  await page.getByRole('radio', { name: /Slot 2/ }).check();
  await page.getByRole('button', { name: /^Beli Badak · 300 kredit/ }).click();
  await expect(page.locator('.credits')).toContainText('700');
  await expect(page.getByRole('group', { name: 'Senjata dibawa' })).toContainText('Badak');
  // tombolnya kini "Di slot 2" (mati), jadi fokus pindah ke baris kredit yang mengumumkan hasilnya
  await expect(page.locator('.credits')).toBeFocused();
  await expect(page.locator('.credits')).toContainText('Badak dibeli dan dipasang');
  await page.getByRole('button', { name: /^Beli Granat asap/ }).click();
  await expect(page.getByRole('group', { name: 'Senjata dibawa' })).toContainText('Granat asap');
  await page.getByRole('button', { name: 'Selesai' }).click();
  const p = await saved(page);
  expect(p.credits).toBe(300);
  expect(p.loadout).toEqual({ primary: 'smg', secondary: 'badak', gear: 'smoke' });

  await startRun(page);
  const group = page.getByRole('group', { name: 'Senjata' });
  await expect(group.getByRole('button', { name: /^2 Badak Pistol/ })).toBeVisible();
  await expect(group.getByRole('button', { name: /^G Granat asap/ })).toBeVisible();
});

test('P02-H1 loker: buka peti suplai, pasang kosmetik, pangkat terlihat', async ({ page, axe }) => {
  await page.goto('/game/');
  await setProgress(page, { crates: 2 });
  await page.getByRole('button', { name: /^Loker/ }).click();
  await expect(page.getByRole('heading', { name: 'Loker' })).toBeVisible();
  await expect(page.getByText('Rekrut')).toBeVisible();
  await axe('S13 loker');
  await page.getByRole('button', { name: 'Buka peti' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Biasa|Langka|Epik|Legenda/ })).toBeVisible();
  await expect(page.getByText('1 peti')).toBeVisible();
  await page.getByRole('button', { name: 'Buka peti' }).click();
  await expect(page.getByText('0 peti')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buka peti' })).toBeDisabled();
  const p = await saved(page);
  expect(p.crates).toBe(0);
  // kosmetik yang dimiliki bisa dipasang; yang terkunci tidak
  const tracers = page.getByRole('radiogroup', { name: 'Jejak peluru' });
  const owned = tracers.getByRole('radio', { disabled: false });
  const n = await owned.count();
  await owned.nth(n - 1).click();
  await expect(owned.nth(n - 1)).toHaveAttribute('aria-checked', 'true');
  expect((await saved(page)).tracer).toBe(await owned.nth(n - 1).getAttribute('data-cos'));
});

test('P03-H1 latihan: tidak bisa kalah, keluar menampilkan ringkasan tanpa kredit', async ({ page }) => {
  await startRun(page, { practice: true });
  expect(await page.evaluate(() => (window as any).__app.debug.game.practice)).toBe(true);
  await expect(page.getByText('Latihan', { exact: true })).toBeVisible();
  await killPlayer(page);
  await page.waitForTimeout(300);
  expect((await game(page)).hp).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Keluar ke beranda' }).click();
  await expect(page.getByRole('heading', { name: 'Latihan selesai' })).toBeVisible();
  expect((await saved(page))?.credits ?? 0).toBe(0);
});

test('P04-H1 granat kilat dan asap memberi efek layar; jatah habis setelah 3', async ({ page }) => {
  await startRun(page, { loadout: { primary: 'smg', secondary: 'pistol', gear: 'flash' } });
  await page.waitForTimeout(3500);
  const btn = page.getByRole('group', { name: 'Senjata' }).getByRole('button', { name: /^G Granat kilat/ });
  await btn.tap();
  await expect(page.locator('.sfx-flash')).toHaveAttribute('data-on', '');
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(1300); await btn.tap(); }
  await expect(btn).toHaveAccessibleName(/sisa 0/);
});

test('P04-E1 pengaturan "kurangi kilat terang" dipakai', async ({ page }) => {
  await page.goto('/game/');
  await page.getByRole('button', { name: 'Pengaturan' }).click();
  await page.getByLabel(/Kurangi kilat terang/).check();
  await expect(page.locator('html')).toHaveAttribute('data-soft-flash', '');
});

test('P05-E1 @desktop setelah boss: power-up dipilih dengan tombol angka', async ({ page }) => {
  await startRun(page);
  await jumpToWave(page, 5);
  await expect.poll(() => game(page).then((g) => g.bossAlive), { timeout: 20_000 }).toBe(true);
  await page.evaluate(() => (window as any).__app.debug.game.debugClearWave());
  const pick = page.getByRole('dialog', { name: 'Pilih power-up' });
  await expect(pick).toBeVisible({ timeout: 15_000 });
  const offered = await page.evaluate(() => (window as any).__app.debug.game.offeredPowers as string[]);
  await page.keyboard.press('2');
  await expect(pick).toBeHidden();
  expect(await page.evaluate(() => (window as any).__app.debug.game.powerLevels)).toMatchObject({ [offered[1]]: 1 });
});
