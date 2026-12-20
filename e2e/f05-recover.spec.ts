// F05 Pulihkan izin yang ditolak
import { test, expect, state } from './fixtures';

test.describe('F05 pulihkan izin kamera', () => {
  test.use({ camera: 'deny-once' });
  test('F05-H1 ditolak, izinkan di browser, "Coba lagi" berhasil', async ({ page }) => {
    await page.goto('/game/');
    await page.getByRole('button', { name: 'Main', exact: true }).click();
    await page.getByRole('button', { name: 'Izinkan' }).click();
    await expect(page.getByRole('alert')).toContainText('Kamera tidak aktif');
    await expect(page.getByRole('alert')).toContainText(/gembok|kamera/);
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await expect(page.getByRole('heading', { name: 'Tentukan arah depan' })).toBeVisible();
    await page.getByRole('button', { name: 'Mulai' }).click();
    await expect.poll(() => state(page)).toBe('playing');
    await expect(page.locator('body')).toHaveAttribute('data-cam', 'on');
  });
});
