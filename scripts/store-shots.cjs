// Tangkapan layar toko (1080x1920) dari game asli, mode tanpa kamera.
// Butuh: npm run build && npx vite preview --port 4173   (lalu node scripts/store-shots.cjs)
// Catatan: ini BUKAN pengganti tangkapan layar dari HP sungguhan dengan kamera aktif.
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, '..', 'replica', 'launch', 'store');
const URL = process.env.URL || 'https://localhost:4173/game/';

(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, ignoreHTTPSErrors: true, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__aim = { yaw: 0, pitch: 0 };
    if (window.DeviceOrientationEvent) DeviceOrientationEvent.requestPermission = async () => 'granted';
    // tanpa kamera: getUserMedia ditolak, pemain memilih main dengan latar gelap
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied', 'NotAllowedError'); };
    setInterval(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: (window.__aim.yaw * 180) / Math.PI, beta: 90 + (window.__aim.pitch * 180) / Math.PI, gamma: 0 })), 16);
  });
  const shot = (n) => page.screenshot({ path: path.join(OUT, n) });

  await page.goto(URL);
  await page.waitForSelector('text=Main');
  await page.waitForTimeout(400);
  await shot('01-beranda.png');
  await page.getByRole('button', { name: 'Main' }).click();
  await page.getByRole('button', { name: 'Izinkan' }).click();
  await page.getByRole('button', { name: /Main tanpa kamera/ }).click();
  await page.getByRole('button', { name: 'Mulai' }).click();

  // bot pembidik (sedikit meleset ke samping supaya drone tidak tertutup crosshair)
  await page.evaluate(() => {
    const g = window.__app.debug.game;
    window.__bot = setInterval(() => {
      const list = g.enemies.filter((e) => !e.dead && e.age > 0.6);
      let t = null, best = 1e9;
      for (const e of list) { const d = e.pos.length(); if (d < best) { best = d; t = e.pos; } }
      for (const b of g.bolts) { const d = b.pos.length(); if (d < 3.5 && d < best) { best = d; t = b.pos; } }
      if (!t || window.__hold) { g.setTrigger(false); return; }
      const yaw = Math.atan2(-t.x, -t.z), pitch = Math.atan2(t.y, Math.hypot(t.x, t.z));
      const a = window.__aim;
      let dy = yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      a.yaw += Math.max(-0.07, Math.min(0.07, dy));
      a.pitch += Math.max(-0.07, Math.min(0.07, pitch - a.pitch));
      const close = Math.abs(dy) < 0.05 && Math.abs(pitch - a.pitch) < 0.05;
      window.__tap = !window.__tap;
      g.setTrigger(close && (g.activeWeapon === 'smg' || window.__tap));
    }, 16);
  });
  const st = () => page.evaluate(() => {
    const g = window.__app.debug.game, a = window.__aim;
    // drone yang terlihat di layar (dekat arah bidik)
    const inView = g.enemies.filter((e) => {
      if (e.dead || e.age < 0.6) return false;
      let dy = Math.atan2(-e.pos.x, -e.pos.z) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      return Math.abs(dy) < 0.45;
    }).length;
    return { wave: g.waveN, kills: g.stats.kills, alive: g.enemies.filter((e) => !e.dead).length, inView, mag: g.arsenal.cur.mag, weapon: g.activeWeapon, state: window.__app.debug.state };
  });
  const burst = async (ms, file) => {
    await page.evaluate(() => { window.__hold = true; window.__app.debug.game.setTrigger(true); });
    await page.waitForTimeout(ms); await shot(file);
    await page.evaluate(() => { window.__hold = false; });
  };

  let got = { kill: false, smg: false, boss: false };
  for (let i = 0; i < 400 && !(got.kill && got.smg && got.boss); i++) {
    await page.waitForTimeout(250);
    const s = await st();
    if (s.state !== 'playing') break;
    if (!got.kill && s.wave >= 2 && s.inView >= 2 && s.mag >= 6) { await burst(70, '02-bidik.png'); got.kill = true; }
    if (s.wave >= 3 && s.weapon === 'pistol') await page.keyboard.press('2');
    if (!got.smg && s.wave >= 3 && s.weapon === 'smg' && s.inView >= 3 && s.mag >= 25) { await burst(220, '03-smg.png'); got.smg = true; }
    if (s.wave === 5 && s.weapon !== 'rocket') await page.keyboard.press('3');
    if (!got.boss && s.wave === 5) {
      const boss = await page.evaluate(() => window.__app.debug.game.enemies.some((e) => e.def.kind === 'boss' && e.age > 1.5));
      if (boss) { await page.waitForTimeout(500); await shot('04-boss.png'); got.boss = true; }
    }
  }
  // kalah untuk layar hasil
  await page.evaluate(() => { clearInterval(window.__bot); window.__app.debug.game.setTrigger(false); });
  await page.waitForFunction(() => window.__app.debug.state === 'gameover', null, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(600);
  await shot('05-hasil.png');
  console.log('shots', JSON.stringify(got), 'errors', JSON.stringify(errors));
  await browser.close();
})();
