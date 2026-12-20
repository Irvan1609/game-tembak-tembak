// M01–M05: mode bareng teman. Room lewat BroadcastChannel (?net=local) antar-tab dalam satu
// konteks browser, pendeteksi orang palsu (window.__fakePeople), kamera palsu Chromium.
// Deteksi sungguhan (MediaPipe) dan PeerJS sungguhan dicek manual: lihat replica/test-plan.md.
import type { BrowserContext, Page } from '@playwright/test';
import { test, expect } from './fixtures';

const URL = '/game/?net=local';

/** Halaman tambahan (pemain lain) dengan penjaga error yang sama. */
async function extraPage(ctx: BrowserContext, errors: string[]) {
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return p;
}

async function openMp(p: Page, name: string, color?: string, gear = 'frag') {
  await p.goto(URL);
  // senjata tes: 1 = pistol (20 damage ke perisai), 2 = roket (60, cepat menumbangkan)
  await p.evaluate((g) => { (window as any).__app.save.progress.loadout = { primary: 'pistol', secondary: 'rocket', gear: g }; }, gear);
  await p.getByRole('button', { name: 'Main bareng teman' }).click();
  await p.getByLabel('Namamu').fill(name);
  if (color) await p.getByRole('radio', { name: color, exact: true }).click();
}

async function createRoom(p: Page) {
  await p.getByRole('button', { name: 'Buat room' }).click();
  const code = (await p.locator('.code').textContent())!.trim();
  expect(code).toMatch(/^[A-Z]{4}$/);
  return code;
}

async function joinRoom(p: Page, code: string) {
  await p.getByLabel('Punya kode room?').fill(code.toLowerCase());
  await p.getByRole('button', { name: 'Gabung' }).click();
  await expect(p.getByRole('heading', { name: new RegExp(`Room ${code}`) })).toBeVisible();
}

const mp = (p: Page) => p.evaluate(() => {
  const d = (window as any).__app.debug.mp.debug;
  return { view: d.view as string, selfId: d.session?.selfId as string, snap: d.pvp?.debug.snap ?? null };
});

/** Tekan tembak sekali (spasi). */
async function tap(p: Page) {
  await p.keyboard.down('Space');
  await p.waitForTimeout(30);
  await p.keyboard.up('Space');
}

test.beforeEach(async ({ context }) => {
  // pendeteksi palsu: satu orang di tengah layar; testId diisi per tes
  await context.addInitScript(() => { (window as any).__fakePeople = []; });
});

test('M01-H1 buat room, teman gabung, bertanding sampai ada juara, lalu kembali ke room', async ({ page, context, guard, axe }) => {
  await openMp(page, 'Ana', 'Merah');
  await axe('menu bareng teman');
  const code = await createRoom(page);
  const start = page.getByRole('button', { name: 'Mulai pertandingan' });
  await expect(page.getByText('Butuh minimal 2 pemain.')).toBeVisible();
  await expect(start).toBeDisabled();

  const budi = await extraPage(context, guard.errors);
  await openMp(budi, 'Budi', 'Biru');
  await joinRoom(budi, code);
  await expect(page.locator('.players li')).toHaveCount(2);
  await expect(page.locator('.players')).toContainText('Budi');
  await expect(budi.locator('.players')).toContainText('Ana');
  await expect(budi.getByText('Tunggu host memulai pertandingan.')).toBeVisible();
  await expect(start).toBeEnabled({ timeout: 30_000 }); // kedua HP siap (kamera + pendeteksi)
  await axe('lobby host');

  // supaya cepat: menang di 1 tag
  await page.evaluate(() => (window as any).__app.debug.mp.debug.session.setConfig({ tagsToWin: 1 }));
  await start.click();
  await expect.poll(() => mp(budi).then((m) => m.view)).toBe('playing');
  await expect(budi.locator('.mp-center')).toHaveAttribute('data-kind', 'count');
  await expect(budi.locator('.mp-feed')).toBeAttached();

  // Budi melihat Ana di tengah layar
  const anaId = (await mp(page)).selfId;
  await budi.evaluate((id) => { (window as any).__fakePeople = [{ x: 0.3, y: 0.2, w: 0.4, h: 0.7, score: 0.9, testId: id }]; }, anaId);
  // tunggu hitung mundur + perlindungan spawn selesai
  await expect.poll(() => mp(budi).then((m) => m.snap?.phase), { timeout: 10_000 }).toBe('playing');
  await expect(budi.locator('.mp-center')).not.toHaveAttribute('data-kind', /count|protect/, { timeout: 5_000 });

  // roket: 3 tembakan menumbangkan (perisai 50 + darah 100, 60 per roket)
  await budi.keyboard.press('2');
  for (let i = 0; i < 3; i++) {
    await tap(budi);
    await budi.waitForTimeout(1350);
  }
  await expect(page.getByRole('heading', { name: 'Budi juara' })).toBeVisible({ timeout: 10_000 });
  await expect(budi.getByRole('heading', { name: 'Kamu juara!' })).toBeVisible();
  const row = budi.getByRole('row', { name: /Budi/ });
  await expect(row).toContainText('1');
  // podium tiga besar dan hadiah (kredit, peti, kemenangan untuk pangkat)
  const podium = budi.getByRole('list', { name: 'Tiga besar' });
  await expect(podium.locator('[data-place="1"]')).toContainText('Budi');
  await expect(podium.locator('[data-place="2"]')).toContainText('Ana');
  await expect(budi.getByText(/^\+\d+ kredit · \+1 peti suplai · kemenangan dicatat/)).toBeVisible();
  const prog = await budi.evaluate(() => (window as any).__app.save.progress);
  expect(prog).toMatchObject({ mpMatches: 1, mpWins: 1, crates: 1 });
  expect(prog.credits).toBeGreaterThan(0);
  await axe('hasil');

  await budi.getByRole('button', { name: 'Kembali ke room' }).click();
  await page.getByRole('button', { name: 'Kembali ke room' }).click();
  await expect(page.getByRole('button', { name: 'Mulai pertandingan' })).toBeEnabled({ timeout: 15_000 });
});

test('M01-H2 tertembak: darah turun, layar tumbang, kembali setelah jeda', async ({ page, context, guard }) => {
  await openMp(page, 'Ana');
  const code = await createRoom(page);
  const budi = await extraPage(context, guard.errors);
  await openMp(budi, 'Budi');
  await joinRoom(budi, code);
  await expect(page.getByRole('button', { name: 'Mulai pertandingan' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Mulai pertandingan' }).click();
  const budiId = await budi.evaluate(() => (window as any).__app.debug.mp.debug.session.selfId);
  await page.evaluate((id) => { (window as any).__fakePeople = [{ x: 0.2, y: 0.1, w: 0.6, h: 0.85, score: 0.9, testId: id }]; }, budiId);
  await expect.poll(() => mp(page).then((m) => m.snap?.phase), { timeout: 10_000 }).toBe('playing');
  await page.waitForTimeout(2200);

  await tap(page); // pistol 20 → perisai 30
  await expect.poll(async () => (await mp(budi)).snap?.players.find((p: any) => p.id === budiId)?.shield).toBe(30);
  await expect(budi.locator('.hud .vitals')).toBeVisible();
  await page.keyboard.press('2');
  for (let i = 0; i < 3; i++) { await tap(page); await page.waitForTimeout(1350); }
  // kartu layar penuh: siapa yang menumbangkan, dengan senjata apa, dan hitung mundur kembali
  const card = budi.getByRole('alert').filter({ hasText: 'Ditumbangkan oleh' });
  await expect(card).toContainText('Ana');
  await expect(card).toContainText('Meteor');
  await expect(card).toContainText('kembali dalam');
  // setelah kartu hilang, hitung mundur tetap di tengah layar
  await expect(card).toBeHidden({ timeout: 5_000 });
  await expect(budi.locator('.mp-center')).toHaveAttribute('data-kind', 'down');
  await expect(budi.locator('.mp-center')).toContainText('kembali dalam');
  await expect(page.locator('.mp-feed')).toContainText('Ana menumbangkan Budi');
  await expect(budi.locator('body')).toHaveAttribute('data-down', '');
  // respawn setelah 5 detik dengan darah penuh
  await expect.poll(async () => (await mp(budi)).snap?.players.find((p: any) => p.id === budiId)?.hp, { timeout: 10_000 }).toBe(100);
  await expect(budi.locator('body')).not.toHaveAttribute('data-down', '');
});

test('M02-N1 kode salah dan room yang tidak ada', async ({ page }) => {
  await openMp(page, 'Ana');
  await page.getByLabel('Punya kode room?').fill('AB');
  await page.getByRole('button', { name: 'Gabung' }).click();
  await expect(page.getByRole('alert')).toContainText('Kode tidak valid');
  await page.getByLabel('Punya kode room?').fill('ZZZZ');
  await page.getByRole('button', { name: 'Gabung' }).click();
  await expect(page.getByRole('alert')).toContainText('Room tidak ditemukan', { timeout: 10_000 });
  // tombol bisa dipakai lagi setelah gagal
  await expect(page.getByRole('button', { name: 'Buat room' })).toBeEnabled();
});

test('M03-E1 host keluar: teman diberi tahu dan kembali ke menu', async ({ page, context, guard }) => {
  await openMp(page, 'Ana');
  const code = await createRoom(page);
  const budi = await extraPage(context, guard.errors);
  await openMp(budi, 'Budi');
  await joinRoom(budi, code);
  await page.getByRole('button', { name: 'Keluar dari room' }).click();
  await expect(page.getByRole('button', { name: 'Main bareng teman' })).toBeVisible();
  await expect(budi.getByRole('alert')).toContainText('Host keluar');
  await expect(budi.getByRole('button', { name: 'Buat room' })).toBeVisible();
});

test('M03-E2 teman keluar di tengah pertandingan: pertandingan dua orang selesai', async ({ page, context, guard }) => {
  await openMp(page, 'Ana');
  const code = await createRoom(page);
  const budi = await extraPage(context, guard.errors);
  await openMp(budi, 'Budi');
  await joinRoom(budi, code);
  await expect(page.getByRole('button', { name: 'Mulai pertandingan' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Mulai pertandingan' }).click();
  await expect.poll(() => mp(budi).then((m) => m.view)).toBe('playing');
  await budi.getByRole('button', { name: 'Jeda' }).click();
  await expect(budi.getByText('Pertandingan tetap berjalan.')).toBeVisible();
  await budi.getByRole('button', { name: 'Keluar dari room' }).click();
  await expect(page.getByRole('heading', { name: /juara/ })).toBeVisible({ timeout: 10_000 });
  await expect(budi.getByRole('button', { name: 'Main bareng teman' })).toBeVisible();
});

test('M04-E1 baju mirip diperingatkan di lobby; room maksimal 6', async ({ page, context, guard }) => {
  await openMp(page, 'Ana', 'Merah');
  const code = await createRoom(page);
  const others: Page[] = [];
  for (const [n, c] of [['Budi', 'Merah'], ['Cici', 'Biru']] as const) {
    const p = await extraPage(context, guard.errors);
    await openMp(p, n, c);
    await joinRoom(p, code);
    others.push(p);
  }
  await expect(page.locator('.players li')).toHaveCount(3);
  await expect(page.getByText('Baju Ana dan Budi terlalu mirip.', { exact: false })).toBeVisible();
  for (const n of ['Dodi', 'Eka', 'Fajar']) {
    const p = await extraPage(context, guard.errors);
    await openMp(p, n);
    await joinRoom(p, code);
  }
  await expect(page.locator('.players li')).toHaveCount(6);
  const late = await extraPage(context, guard.errors);
  await openMp(late, 'Gita');
  await late.getByLabel('Punya kode room?').fill(code);
  await late.getByRole('button', { name: 'Gabung' }).click();
  await expect(late.getByRole('alert')).toContainText('Room penuh');
});

test('M05-H1 nama dan warna baju diingat; warna pilihan tampil terpilih', async ({ page }) => {
  await openMp(page, 'Rani', 'Kuning');
  await expect(page.getByRole('radio', { name: 'Kuning', exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel('Namamu').blur();
  await page.reload();
  await page.getByRole('button', { name: 'Main bareng teman' }).click();
  await expect(page.getByLabel('Namamu')).toHaveValue('Rani');
  await expect(page.getByRole('radio', { name: 'Kuning', exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Kembali' }).click();
  await expect(page.getByRole('button', { name: 'Main', exact: true })).toBeVisible();
});

test('M05-H2 scan baju dengan kamera depan menyimpan warna @desktop', async ({ page }) => {
  await openMp(page, 'Rani');
  await page.getByRole('button', { name: 'Scan baju dengan kamera depan' }).click();
  const cap = page.getByRole('button', { name: 'Ambil warna' });
  await expect(cap).toBeEnabled({ timeout: 10_000 });
  await cap.click();
  await expect(page.getByRole('alert')).toContainText('Warna baju tersimpan');
  const sig = await page.evaluate(() => JSON.parse(localStorage.getItem('kitar/mp')!).sig);
  expect(sig).toEqual({ L: expect.any(Number), a: expect.any(Number), b: expect.any(Number) });
});

test('M06-H1 baju sama warna: kompas memilih pemain yang menghadap balik ke penembak', async ({ page, context, guard }) => {
  // Ana menghadap utara (0°). Budi menghadap selatan (180°) = ke arah Ana. Cici menghadap timur.
  const pages: [Page, string, number][] = [[page, 'Ana', 0]];
  await page.addInitScript(() => { (window as any).__heading = 0; });
  await openMp(page, 'Ana', 'Merah');
  const code = await createRoom(page);
  for (const [n, h] of [['Budi', 180], ['Cici', 90]] as const) {
    const p = await extraPage(context, guard.errors);
    await p.addInitScript((h) => { (window as any).__heading = h; }, h);
    await openMp(p, n, 'Merah');
    await joinRoom(p, code);
    pages.push([p, n, h]);
  }
  await expect(page.locator('.players .pc')).toHaveCount(3, { timeout: 30_000 }); // semua HP punya kompas
  await expect(page.getByText('Baju Ana dan Budi terlalu mirip.', { exact: false })).toBeVisible();
  const start = page.getByRole('button', { name: 'Mulai pertandingan' });
  await expect(start).toBeEnabled({ timeout: 30_000 });
  await start.click();

  // Ana melihat satu orang berbaju merah tepat di tengah layar
  const red = await page.evaluate(() => (window as any).__app.debug.mp.debug.profile.sig);
  await page.evaluate((sig) => { (window as any).__fakePeople = [{ x: 0.35, y: 0.1, w: 0.3, h: 0.85, score: 0.9, testSig: sig }]; }, red);
  await expect.poll(() => mp(page).then((m) => m.snap?.phase), { timeout: 10_000 }).toBe('playing');
  // arah kompas Budi dan Cici sudah sampai ke Ana lewat host
  await expect.poll(() => mp(page).then((m) => m.snap?.players.map((p: any) => p.heading).sort())).toEqual([0, 180, 90].sort());
  await page.waitForTimeout(2300); // perlindungan spawn

  const ids = Object.fromEntries(await Promise.all(pages.map(async ([p, n]) => [n, (await mp(p)).selfId] as const)));
  // label nama di atas bingkai
  await expect.poll(() => page.evaluate(() => (window as any).__app.debug.mp.debug.pvp.debug.labels)).toEqual([ids.Budi]);
  await tap(page);
  await expect.poll(async () => (await mp(page)).snap?.players.find((p: any) => p.id === ids.Budi)?.shield).toBe(30);
  expect((await mp(page)).snap?.players.find((p: any) => p.id === ids.Cici)?.shield).toBe(50);
  // ingatan arah: Budi terakhir terlihat di utara
  const memo = await page.evaluate(() => (window as any).__app.debug.mp.debug.pvp.debug.memory);
  expect(Math.round(memo[ids.Budi].bearing)).toBe(0);

  // Cici berbalik menghadap Ana, Budi berbalik ke barat: orang di tengah sekarang Cici?
  // Ingatan arah masih menunjuk Budi, jadi game tidak yakin → tidak ada yang kena, muncul petunjuk.
  const [budi, cici] = [pages[1][0], pages[2][0]];
  await budi.evaluate(() => { (window as any).__heading = 270; });
  await cici.evaluate(() => { (window as any).__heading = 180; });
  await expect.poll(() => mp(page).then((m) => m.snap?.players.find((p: any) => p.id === ids.Cici)?.heading)).toBe(180);
  await page.waitForTimeout(400);
  await tap(page);
  await expect(page.locator('.mp-hint')).toContainText(/Tidak yakin|tidak dikenali/);
});

test('M07-H1 dua tim, satu nyawa: rekan setim tidak bisa ditembak, tim terakhir yang bertahan menang', async ({ page, context, guard, axe }) => {
  await openMp(page, 'Ana', 'Merah');
  const code = await createRoom(page);
  const budi = await extraPage(context, guard.errors);
  await openMp(budi, 'Budi', 'Biru');
  await joinRoom(budi, code);
  const cici = await extraPage(context, guard.errors);
  await openMp(cici, 'Cici', 'Hijau');
  await joinRoom(cici, code);

  await page.getByLabel('Mode').selectOption('teams');
  await page.getByLabel('Aturan', { exact: true }).selectOption('life');
  await expect(page.locator('.rules')).toHaveText(/^Dua tim · satu nyawa/);
  await expect(budi.locator('.rules')).toHaveText(/^Dua tim · satu nyawa/);
  // pemain dibagi rata: Ana & Cici di Tim Biru, Budi di Tim Jingga
  await expect(page.locator('.players li[data-team="0"]')).toHaveCount(2);
  await expect(page.locator('.players li[data-team="1"]')).toContainText('Budi');
  await expect(page.getByLabel('Menang di')).toBeHidden(); // satu nyawa: tanpa target tag
  await axe('lobby tim');
  // Cici pindah ke Tim Jingga lalu kembali
  await cici.getByRole('button', { name: 'Masuk Tim Jingga' }).click();
  await expect(page.locator('.players li[data-team="1"]')).toHaveCount(2);
  await cici.getByRole('button', { name: 'Masuk Tim Biru' }).click();
  await expect(cici.getByRole('button', { name: 'Masuk Tim Biru' })).toHaveAttribute('aria-pressed', 'true');

  const start = page.getByRole('button', { name: 'Mulai pertandingan' });
  await expect(start).toBeEnabled({ timeout: 30_000 });
  await start.click();
  const ids = Object.fromEntries(await Promise.all([['Ana', page], ['Budi', budi], ['Cici', cici]].map(async ([n, p]) => [n, (await mp(p as Page)).selfId])));
  await expect.poll(() => mp(page).then((m) => m.snap?.phase), { timeout: 10_000 }).toBe('playing');
  await page.waitForTimeout(2200);

  // rekan setim di bidikan: tidak dilaporkan
  await page.evaluate((id) => { (window as any).__fakePeople = [{ x: 0.2, y: 0.1, w: 0.6, h: 0.85, score: 0.9, testId: id }]; }, ids.Cici);
  await tap(page);
  await page.waitForTimeout(600);
  expect((await mp(cici)).snap?.players.find((p: any) => p.id === ids.Cici)?.shield).toBe(50);

  // lawan: Budi tumbang dan keluar
  await page.evaluate((id) => { (window as any).__fakePeople = [{ x: 0.2, y: 0.1, w: 0.6, h: 0.85, score: 0.9, testId: id }]; }, ids.Budi);
  // tunggu pendeteksi melihat Budi (bukan Cici lagi) sebelum menembak
  await expect.poll(() => page.evaluate(() => (window as any).__app.debug.mp.debug.pvp.debug.people[0]?.testId)).toBe(ids.Budi);
  await page.keyboard.press('2');
  for (let i = 0; i < 3; i++) { await tap(page); await page.waitForTimeout(1350); }
  await expect(page.getByRole('heading', { name: 'Timmu menang!' })).toBeVisible({ timeout: 10_000 });
  await expect(cici.getByRole('heading', { name: 'Timmu menang!' })).toBeVisible();
  await expect(budi.getByRole('heading', { name: 'Tim Biru menang' })).toBeVisible();
  await expect(budi.getByRole('row', { name: /Budi/ })).toContainText('Tim Jingga');
  await axe('hasil tim');
  expect(await budi.evaluate(() => (window as any).__app.save.progress.mpWins)).toBe(0);
  expect(await cici.evaluate(() => (window as any).__app.save.progress.mpWins)).toBe(1);
});

test('M07-H2 granat: ledak melukai lawan di bidikan, kilat memutihkan layar semua orang', async ({ page, context, guard }) => {
  await openMp(page, 'Ana', 'Merah');
  const code = await createRoom(page);
  const budi = await extraPage(context, guard.errors);
  await openMp(budi, 'Budi', 'Biru', 'flash');
  await joinRoom(budi, code);
  await expect(page.getByRole('button', { name: 'Mulai pertandingan' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Mulai pertandingan' }).click();
  const budiId = (await mp(budi)).selfId;
  await page.evaluate((id) => { (window as any).__fakePeople = [{ x: 0.2, y: 0.1, w: 0.6, h: 0.85, score: 0.9, testId: id }]; }, budiId);
  await expect.poll(() => mp(page).then((m) => m.snap?.phase), { timeout: 10_000 }).toBe('playing');
  await page.waitForTimeout(2200);

  await page.keyboard.press('g'); // granat ledak 55: perisai 50 habis, darah 95
  await expect.poll(async () => (await mp(budi)).snap?.players.find((p: any) => p.id === budiId)?.hp).toBe(95);
  await expect(page.getByRole('group', { name: 'Senjata' }).getByRole('button', { name: /^G Granat ledak, sisa 2/ })).toBeVisible();

  await budi.getByRole('group', { name: 'Senjata' }).getByRole('button', { name: /^G Granat kilat/ }).click();
  await expect(page.locator('.sfx-flash')).toHaveAttribute('data-on', '');
  await expect(budi.locator('.sfx-flash')).toHaveAttribute('data-on', '');
  await expect(page.locator('.mp-feed')).toContainText('Budi melempar granat kilat');
});

test('M07-E1 senjata setara: senjata dari gudang tidak dipakai', async ({ page, context, guard }) => {
  await openMp(page, 'Ana', 'Merah');
  const code = await createRoom(page);
  const budi = await extraPage(context, guard.errors);
  await openMp(budi, 'Budi', 'Biru');
  await joinRoom(budi, code);
  await page.getByLabel('Aturan senjata').selectOption('even');
  await expect(budi.locator('.rules')).toContainText('senjata setara');
  await expect(page.getByRole('button', { name: 'Mulai pertandingan' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Mulai pertandingan' }).click();
  await expect.poll(() => mp(budi).then((m) => m.view)).toBe('playing');
  // loadout tes (pistol + roket) diganti senjata dasar
  const slots = await budi.evaluate(() => (window as any).__app.debug.mp.debug.pvp.debug.arsenal.slots);
  expect(slots).toEqual(['smg', 'pistol']);
});
