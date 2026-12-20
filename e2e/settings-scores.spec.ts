// S10 Pengaturan dan S11 Skor
import { test, expect, startRun, killPlayer } from './fixtures';

test.describe('pengaturan', () => {
  test('S10-H1 mode kidal memindah tombol tembak dan tersimpan setelah muat ulang', async ({ page, axe }) => {
    await page.goto('/game/');
    await page.getByRole('button', { name: 'Pengaturan' }).click();
    await expect(page.getByRole('heading', { name: 'Pengaturan' })).toBeVisible();
    await axe('S10 pengaturan');
    await page.getByLabel(/Mode kidal/).check();
    await page.getByLabel(/Volume efek suara/).fill('0.3');
    await page.getByRole('button', { name: 'Selesai' }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Pengaturan' }).click();
    await expect(page.getByLabel(/Mode kidal/)).toBeChecked();
    await expect(page.getByLabel(/Volume efek suara/)).toHaveValue('0.3');
    await page.getByRole('button', { name: 'Selesai' }).click();
    await startRun(page);
    const box = await page.getByRole('button', { name: 'Tembak' }).boundingBox();
    expect(box!.x + box!.width / 2).toBeLessThan(390 / 2);
  });

  test('S10-E1 mematikan kamera dari pengaturan saat jeda', async ({ page }) => {
    await startRun(page);
    await expect(page.locator('body')).toHaveAttribute('data-cam', 'on');
    await page.getByRole('button', { name: 'Jeda' }).click();
    await page.getByRole('button', { name: 'Pengaturan' }).click();
    await page.getByLabel(/Pakai kamera/).uncheck();
    await expect(page.locator('body')).toHaveAttribute('data-cam', 'off');
    await page.getByRole('button', { name: 'Selesai' }).click();
    await expect(page.getByRole('heading', { name: 'Jeda' })).toBeVisible();
  });

  test.describe('data simpanan rusak', () => {
    test.use({ savedState: '{"version":1,"bestScores":"bukan-array",' });
    test('S10-E2 simpanan rusak tidak membuat game macet', async ({ page }) => {
      await page.goto('/game/');
      await expect(page.getByRole('button', { name: 'Main', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Skor' }).click();
      await expect(page.getByText('Belum ada skor. Main satu ronde dulu.')).toBeVisible();
    });
  });
});

test.describe('skor', () => {
  test('S11-E1 kosong: pesan ajakan main', async ({ page, axe }) => {
    await page.goto('/game/');
    await page.getByRole('button', { name: 'Skor' }).click();
    await expect(page.getByText('Belum ada skor. Main satu ronde dulu.')).toBeVisible();
    await axe('S11 skor kosong');
  });

  test('S11-H1 skor run tampil di daftar dan di beranda', async ({ page, axe }) => {
    await startRun(page);
    await page.evaluate(() => { (window as any).__app.debug.game.stats.score = 1234; });
    await killPlayer(page);
    await page.getByRole('button', { name: 'Beranda' }).click();
    await expect(page.getByText(/Skor terbaik/)).toContainText('1.234');
    await page.getByRole('button', { name: 'Skor' }).click();
    await expect(page.getByRole('listitem').first()).toContainText('1.234');
    await axe('S11 skor terisi');
  });
});
