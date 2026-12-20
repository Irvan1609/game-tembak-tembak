// Halaman situs: /tentang/, /privasi/, /ketentuan/
import { test, expect } from './fixtures';

for (const path of ['/tentang/', '/privasi/', '/ketentuan/']) {
  test(`SITE ${path} tanpa error, tanpa scroll horizontal, lolos axe`, async ({ page, axe }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await axe(path);
  });
}

test('SITE-H2 alamat lama diteruskan ke /game/, termasuk ?net=local', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/game\/$/);
  await expect(page.getByRole('button', { name: 'Main', exact: true })).toBeVisible();
  await page.goto('/?net=local');
  await expect(page).toHaveURL(/\/game\/\?net=local$/);
});

test('SITE-H1 dari landing ke game, privasi dan ketentuan', async ({ page }) => {
  await page.goto('/tentang/');
  await page.getByRole('link', { name: 'Privasi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kebijakan privasi' })).toBeVisible();
  await page.getByRole('link', { name: 'Ketentuan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ketentuan penggunaan' })).toBeVisible();
  await page.getByRole('link', { name: 'Main', exact: true }).first().click();
  await expect(page).toHaveURL(/\/game\/$/);
  await expect(page.getByRole('button', { name: 'Main', exact: true })).toBeVisible();
});

test('SITE-E1 @desktop landing di 1440px dan tanya jawab bisa dibuka dengan keyboard', async ({ page, axe }) => {
  await page.goto('/tentang/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Lewati ke isi' })).toBeFocused();
  const q = page.getByText('Apakah kamera saya direkam?');
  await q.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/tidak pernah meninggalkan HP-mu/)).toBeVisible();
  await axe('landing 1440');
});
