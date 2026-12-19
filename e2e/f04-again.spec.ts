// F04 Main lagi setelah kalah
import { test, expect, startRun, state, game, killPlayer } from './fixtures';

test.describe('F04 main lagi', () => {
  test('F04-H1 "Satu ronde lagi" memulai run baru dengan statistik bersih', async ({ page }) => {
    await startRun(page);
    await page.waitForTimeout(3500);
    await page.getByRole('button', { name: 'Tembak' }).tap();
    await killPlayer(page);
    await page.getByRole('button', { name: 'Satu ronde lagi' }).click();
    // izin tidak ditanya ulang
    await expect(page.getByRole('heading', { name: 'Dua izin, lalu langsung main' })).toHaveCount(0);
    const mulai = page.getByRole('button', { name: 'Mulai' });
    if (await mulai.isVisible()) await mulai.click();
    await expect.poll(() => state(page)).toBe('playing');
    const g = await game(page);
    expect(g.score).toBe(0);
    expect(g.hp).toBe(100);
    expect(g.weapon).toBe('smg'); // senjata utama bawaan
  });

  test('F04-H2 jumlah klik dari layar hasil sampai bermain', async ({ page }) => {
    await startRun(page);
    await killPlayer(page);
    let clicks = 0;
    await page.getByRole('button', { name: 'Satu ronde lagi' }).click(); clicks++;
    if ((await state(page)) !== 'playing') { await page.getByRole('button', { name: 'Mulai' }).click(); clicks++; }
    await expect.poll(() => state(page)).toBe('playing');
    // recon: 1 klik (izin sudah ada, kalibrasi dipertahankan)
    expect(clicks).toBe(1);
  });
});
