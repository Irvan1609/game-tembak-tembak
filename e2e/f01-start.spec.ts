// F01 Pemain baru mulai main: S01 -> S02 -> S03 -> S05
import { test, expect, startRun, state } from './fixtures';

test.describe('F01 mulai main', () => {
  test('F01-H1 jalur mulus: kamera + sensor, 3 klik sampai bermain', async ({ page, axe }) => {
    await page.goto('/game/');
    await expect(page.getByRole('heading', { name: 'KITAR' })).toBeVisible();
    await axe('S01 beranda');
    await page.getByRole('button', { name: 'Main', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dua izin, lalu langsung main' })).toBeVisible();
    await axe('S02 izin');
    await page.getByRole('button', { name: 'Izinkan' }).click();
    await expect(page.getByRole('heading', { name: 'Tentukan arah depan' })).toBeVisible();
    await axe('S03 kalibrasi');
    await expect.poll(() => page.evaluate(() => (document.getElementById('cam') as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Mulai' }).click();
    await expect.poll(() => state(page)).toBe('playing');
    await expect(page.getByRole('button', { name: 'Tembak' })).toBeVisible();
    await expect(page.getByRole('meter', { name: /Darah/ })).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-cam', 'on');
    await axe('S05 arena');
  });

  test.describe('kamera ditolak', () => {
  test.use({ camera: 'denied' });
  test('F01-N1 kamera ditolak: pesan jelas + main tanpa kamera', async ({ page, axe }) => {
    await page.goto('/game/');
    await page.getByRole('button', { name: 'Main', exact: true }).click();
    await page.getByRole('button', { name: 'Izinkan' }).click();
    await expect(page.getByRole('alert')).toContainText('Kamera tidak aktif');
    await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
    await axe('S02 kamera ditolak');
    await page.getByRole('button', { name: /Main tanpa kamera/ }).click();
    await page.getByRole('button', { name: 'Mulai' }).click();
    await expect.poll(() => state(page)).toBe('playing');
    await expect(page.locator('body')).toHaveAttribute('data-cam', 'off');
  });
  });

  test.describe('sensor gerak ditolak', () => {
    test.use({ motion: 'denied' });
    test('F01-N2 beralih ke mode seret dan tetap bisa main', async ({ page }) => {
      await page.goto('/game/');
      await page.getByRole('button', { name: 'Main', exact: true }).click();
      await page.getByRole('button', { name: 'Izinkan' }).click();
      await page.getByRole('button', { name: 'Lanjut' }).click();
      await expect(page.getByText(/Seret layar/)).toBeVisible();
      await page.getByRole('button', { name: 'Mulai' }).click();
      await expect.poll(() => state(page)).toBe('playing');
      expect(await page.evaluate(() => (window as any).__app.debug.orientation.mode)).toBe('drag');
    });
  });

  test.describe('tanpa sensor (laptop)', () => {
    test.use({ motion: 'none' });
    test('F01-E1 @desktop mouse menyeret arah pandang, Spasi menembak', async ({ page }) => {
      await startRun(page);
      const yaw0 = await page.evaluate(() => (window as any).__app.debug.orientation.yaw);
      await page.mouse.move(700, 450);
      await page.mouse.down();
      await page.mouse.move(400, 450, { steps: 10 });
      await page.mouse.up();
      const yaw1 = await page.evaluate(() => (window as any).__app.debug.orientation.yaw);
      expect(Math.abs(yaw1 - yaw0)).toBeGreaterThan(0.2);
      const shots0 = await page.evaluate(() => (window as any).__app.debug.game.stats.shots);
      await page.waitForTimeout(3500); // tunggu jeda "Bersiap"
      await page.keyboard.down('Space');
      await page.waitForTimeout(80);
      await page.keyboard.up('Space');
      await expect.poll(() => page.evaluate(() => (window as any).__app.debug.game.stats.shots)).toBeGreaterThan(shots0);
    });
  });

  test('F01-E2 dibuka lewat http: peringatan di beranda', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'isSecureContext', { value: false }));
    await page.goto('/game/');
    await expect(page.getByRole('note').filter({ hasText: 'Kamera tidak bisa dipakai di alamat ini' })).toBeVisible();
  });

  test('F01-E3 browser di dalam aplikasi: saran buka di Chrome/Safari', async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140 Mobile Instagram 300.0', ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto('/game/');
    await expect(page.getByRole('note').filter({ hasText: 'Sebaiknya buka di Chrome atau Safari' })).toBeVisible();
    await ctx.close();
  });

  test('F01-E4 @desktop hanya keyboard sampai bermain', async ({ page }) => {
    await page.goto('/game/');
    await expect(page.getByRole('button', { name: 'Main', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Izinkan' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Mulai' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => state(page)).toBe('playing');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Lanjut' })).toBeFocused();
  });

  test('F01-E5 tombol Kembali di layar izin', async ({ page }) => {
    await page.goto('/game/');
    await page.getByRole('button', { name: 'Main', exact: true }).click();
    await page.getByRole('button', { name: 'Kembali' }).click();
    await expect(page.getByRole('button', { name: 'Main', exact: true })).toBeVisible();
  });

  test('F01-E6 muat ulang di tengah permainan kembali ke beranda tanpa error', async ({ page }) => {
    await startRun(page);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Main', exact: true })).toBeVisible();
    expect(await state(page)).toBe('home');
  });

  for (const [w, h] of [[390, 844], [320, 568]] as const) {
    test(`F01-E7 tanpa scroll horizontal di ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      await page.goto('/game/');
      expect(await noOverflow()).toBe(true);
      await page.getByRole('button', { name: 'Main', exact: true }).click();
      expect(await noOverflow()).toBe(true);
      await page.getByRole('button', { name: 'Izinkan' }).click();
      await page.getByRole('button', { name: 'Mulai' }).click();
      await expect.poll(() => state(page)).toBe('playing');
      expect(await noOverflow()).toBe(true);
      // tombol tembak dan senjata tidak saling menutupi
      const fire = await page.getByRole('button', { name: 'Tembak' }).boundingBox();
      const weapons = await page.getByRole('group', { name: 'Senjata' }).boundingBox();
      expect(fire && weapons).toBeTruthy();
      const overlap = !(fire!.x >= weapons!.x + weapons!.width || weapons!.x >= fire!.x + fire!.width || fire!.y >= weapons!.y + weapons!.height || weapons!.y >= fire!.y + fire!.height);
      expect(overlap).toBe(false);
    });
  }
});
