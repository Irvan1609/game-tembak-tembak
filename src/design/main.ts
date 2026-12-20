// Halaman uji sistem desain: galeri semua state komponen + demo HUD interaktif.
// design.html          -> galeri
// design.html#demo     -> HUD layar penuh yang bisa dimainkan (tanpa kamera/3D)
import '../ui/base.css';
import '../ui/hud.css';
import './design.css';
import tokens from '../../replica/design/tokens.json';
import {
  AimButton, AmmoCounter, Crosshair, EdgeArrows, FireButton, Hud, Vitals, WavePill, WeaponSwitcher,
} from '../ui/hud';
import type { WeaponId } from '../data/balance';

/** Senjata contoh di halaman desain: utama, cadangan, dan roket. */
const DEMO: WeaponId[] = ['smg', 'pistol', 'rocket'];
import { PLAYER, WEAPONS } from '../data/balance';
import { MuzzleFlash } from '../fx/muzzle-flash';
import { sfx, type SfxId } from '../audio/sfx';

type Cam = 'cam-dark' | 'cam-light' | 'cam-busy';
const app = document.getElementById('app')!;
let cam: Cam = (localStorage.getItem('design-cam') as Cam) || 'cam-busy';

const el = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

// Audio dibuka pada gestur pertama di mana pun.
addEventListener('pointerdown', () => void sfx.unlock(), { once: true, capture: true });
addEventListener('keydown', () => void sfx.unlock(), { once: true, capture: true });

function camChips(onChange: () => void) {
  const wrap = el('<div style="display:flex;gap:8px;flex-wrap:wrap"></div>');
  for (const [k, label] of [['cam-dark', 'Kamera gelap'], ['cam-light', 'Kamera terang'], ['cam-busy', 'Kamera ramai']] as const) {
    const b = el(`<button class="chip" type="button" aria-pressed="${cam === k}">${label}</button>`);
    b.onclick = () => {
      cam = k;
      localStorage.setItem('design-cam', k);
      wrap.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      onChange();
    };
    wrap.append(b);
  }
  return wrap;
}

// =========================================================================== galeri
function gallery() {
  app.innerHTML = '';
  const root = el('<div class="design"></div>');
  const header = el('<header><h1>Sistem desain HUD</h1></header>');
  const stages: HTMLElement[] = [];
  const applyCam = () => stages.forEach((s) => (s.className = `card__stage ${cam}`));
  header.append(camChips(applyCam));
  const demoLink = el('<a class="chip" href="#demo" style="text-decoration:none">Buka demo HUD ▶</a>');
  header.append(demoLink);
  root.append(header);

  const section = (title: string) => {
    root.append(el(`<h2>${title}</h2>`));
    const g = el('<div class="grid"></div>');
    root.append(g);
    return g;
  };
  const card = (grid: HTMLElement, label: string, node: Node) => {
    const c = el(`<div class="card"><div class="card__stage"></div><div class="card__label">${label}</div></div>`);
    const st = c.querySelector<HTMLElement>('.card__stage')!;
    st.append(node);
    stages.push(st);
    grid.append(c);
  };

  // --- warna
  root.append(el('<h2>Warna</h2>'));
  const sw = el('<div class="swatches"></div>');
  for (const [k, v] of Object.entries(tokens.color)) {
    sw.append(el(`<div class="swatch"><i style="background:${v}"></i><span>${k}<br>${v}</span></div>`));
  }
  root.append(sw);

  // --- crosshair
  const gx = section('Crosshair');
  const xs: [string, (c: Crosshair) => void][] = [
    ['Pistol, diam', () => {}],
    ['Pistol, di atas musuh', (c) => c.setTarget(true)],
    ['Pistol, AIM', (c) => c.setAim(true)],
    ['SMG, sebar normal', (c) => { c.setWeapon('smg'); c.setSpread(8); }],
    ['SMG, sebar AIM', (c) => { c.setWeapon('smg'); c.setSpread(3); c.setAim(true); }],
    ['Roket', (c) => c.setWeapon('rocket')],
    ['Mengisi ulang 60%', (c) => c.setReload(0.6)],
  ];
  for (const [label, f] of xs) {
    const c = new Crosshair('pistol');
    f(c);
    card(gx, label, c.el);
  }
  const hitC = new Crosshair('pistol');
  const hitBtn = el('<div style="display:grid;gap:8px;justify-items:center"></div>');
  const b1 = el('<button class="chip" type="button">Kena</button>');
  const b2 = el('<button class="chip" type="button">Hancur</button>');
  b1.onclick = () => { hitC.hit(false); sfx.play('hit'); };
  b2.onclick = () => { hitC.hit(true); sfx.play('kill'); };
  hitBtn.append(hitC.el, el('<div style="display:flex;gap:8px"></div>'));
  hitBtn.lastElementChild!.append(b1, b2);
  card(gx, 'Hit marker (tekan tombolnya)', hitBtn);

  // --- vitals
  const gv = section('Darah & perisai');
  const vit: [string, number, number, boolean][] = [
    ['Penuh', 100, 50, false],
    ['Perisai berkurang', 100, 20, false],
    ['Perisai mengisi ulang', 82, 18, true],
    ['Perisai habis, darah rendah', 30, 0, false],
    ['Darah kritis', 12, 0, false],
  ];
  for (const [label, hp, sh, rc] of vit) {
    const v = new Vitals();
    v.set(hp, PLAYER.maxHp, sh, PLAYER.maxShield, rc);
    card(gv, label, v.el);
  }

  // --- senjata
  const gw = section('Pemilih senjata');
  const states: [string, (w: WeaponSwitcher) => void][] = [
    ['Pistol aktif, semua penuh', (w) => w.setActive('pistol')],
    ['SMG aktif, pistol kosong', (w) => { w.setActive('smg'); w.setAmmo('pistol', 0, 'empty'); w.setAmmo('smg', 22, 'ready'); }],
    ['Roket mengisi ulang, granat tinggal 1', (w) => { w.setActive('rocket'); w.setAmmo('rocket', 0, 'reloading'); w.setGear(1); }],
  ];
  for (const [label, f] of states) {
    const w = new WeaponSwitcher((k) => { w.setActive(k); sfx.play('switch'); }, () => sfx.play('throw'));
    w.setSlots(DEMO, 'frag');
    for (const k of DEMO) w.setAmmo(k, WEAPONS[k].magazine, 'ready');
    f(w);
    card(gw, label, w.el);
  }

  // --- tombol tembak / aim / amunisi
  const gf = section('Tombol tembak, AIM, amunisi');
  for (const [label, s, p] of [['Siap (semi)', 'semi', 0], ['Mengisi ulang 40%', 'reloading', 0.4], ['Kosong', 'empty', 0]] as const) {
    const f = new FireButton(() => {});
    f.setState(s);
    f.setReloadProgress(p);
    card(gf, label, f.el);
  }
  const fp = new FireButton(() => {});
  fp.setState('auto');
  fp.el.setAttribute('data-pressed', '');
  card(gf, 'Ditahan (otomatis)', fp.el);
  const a1 = new AimButton(() => sfx.play('aim'));
  card(gf, 'AIM mati (tekan)', a1.el);
  const a2 = new AimButton(() => {});
  a2.set(true);
  card(gf, 'AIM aktif', a2.el);
  for (const [label, m, s] of [['Amunisi normal', 12, 'ok'], ['Amunisi rendah', 3, 'low'], ['Kosong', 0, 'empty'], ['Mengisi ulang', 0, 'reloading']] as const) {
    const am = new AmmoCounter();
    am.set(m, 12, s);
    card(gf, label, am.el);
  }

  // --- gelombang
  const gwv = section('Gelombang');
  const wv1 = new WavePill();
  wv1.set(4, 7);
  card(gwv, 'Gelombang normal', wv1.el);
  const wv2 = new WavePill();
  wv2.set(5, 1, true);
  card(gwv, 'Gelombang boss', wv2.el);
  const arrowsWrap = el('<div style="position:relative;width:100%;height:120px"></div>');
  card(gwv, 'Panah musuh di luar layar (lihat demo)', arrowsWrap);
  void EdgeArrows;

  // --- suara
  root.append(el('<h2>Efek suara sintetis</h2>'));
  const row = el('<div class="sfx-row"></div>');
  const ids: [SfxId, string][] = [
    ['pistol', 'Pistol'], ['smg', 'SMG'], ['rocket', 'Roket'], ['explosion', 'Ledakan'], ['empty', 'Kosong'],
    ['reload', 'Isi ulang'], ['switch', 'Ganti senjata'], ['hit', 'Kena'], ['kill', 'Hancur'], ['shieldHit', 'Perisai kena'],
    ['shieldBreak', 'Perisai pecah'], ['shieldUp', 'Perisai pulih'], ['hurt', 'Terluka'], ['aim', 'AIM'], ['ui', 'UI'],
  ];
  for (const [id, label] of ids) {
    const b = el(`<button class="chip" type="button">${label}</button>`);
    b.onclick = async () => { await sfx.unlock(); sfx.play(id); };
    row.append(b);
  }
  root.append(row);

  app.append(root);
  applyCam();
}

// =========================================================================== demo
function demo() {
  app.innerHTML = '';
  const stage = el(`<div class="demo ${cam}"></div>`);
  const ammo: Record<string, number> = Object.fromEntries(DEMO.map((k) => [k, WEAPONS[k].magazine]));
  let weapon: WeaponId = 'pistol';
  let aim = false;
  let triggerDown = false;
  let lastShot = -Infinity;
  let reloadUntil = 0, reloadStart = 0;
  let hp = PLAYER.maxHp, shield = PLAYER.maxShield, lastHurt = 0;
  let score = 0, left = 9;

  const hud = new Hud({
    onFire: (down) => { triggerDown = down; if (down) tryFire(performance.now(), true); },
    onAim: (on) => { aim = on; hud.crosshair.setAim(on); sfx.play('aim'); syncSpread(); },
    onWeapon: (w) => selectWeapon(w),
    onGear: () => sfx.play('throw'),
    onPause: () => { location.hash = ''; },
  });
  const flash = new MuzzleFlash(MuzzleFlash.colorsFromCss(), hud.el);

  const tools = el('<div class="demo__tools"></div>');
  const btn = (label: string, f: () => void) => {
    const b = el(`<button class="chip" type="button">${label}</button>`);
    b.style.pointerEvents = 'auto';
    b.onclick = f;
    tools.append(b);
  };
  btn('Terkena 15', () => hurt(15));
  btn('Pulihkan', () => { hp = PLAYER.maxHp; shield = PLAYER.maxShield; });
  btn('Kiri/kanan', () => hud.setHand(hud.el.dataset.hand === 'left' ? 'right' : 'left'));
  btn('Gerak lambat', () => { flash.timeScale = flash.timeScale === 1 ? 0.04 : 1; });
  tools.append(camChips(() => (stage.className = `demo ${cam}`)));
  const hint = el('<div class="demo__hint scrim">1/2/3 senjata · Spasi tembak · R isi ulang · A bidik</div>');

  stage.append(hint, tools, hud.el, flash.canvas);
  app.append(stage);
  hud.setHand('right');
  hud.wave.set(3, left);

  function syncSpread() {
    const d = WEAPONS[weapon];
    hud.crosshair.setSpread((aim ? d.aimSpreadDeg : d.spreadDeg) * 3 + 2);
  }

  function selectWeapon(w: WeaponId) {
    if (w === weapon) return;
    weapon = w;
    reloadUntil = 0;
    hud.crosshair.setWeapon(WEAPONS[w].cls);
    hud.crosshair.setAim(aim);
    syncSpread();
    sfx.play('switch');
  }

  function startReload(now: number) {
    if (reloadUntil > now || ammo[weapon] === WEAPONS[weapon].magazine) return;
    reloadStart = now;
    reloadUntil = now + WEAPONS[weapon].reloadMs;
    sfx.play('reload');
  }

  function tryFire(now: number, fromPress: boolean) {
    const d = WEAPONS[weapon];
    if (reloadUntil > now) return;
    if (now - lastShot < 1000 / d.fireRate) return;
    if (d.fireMode !== 'auto' && !fromPress) return;
    if (ammo[weapon] <= 0) {
      if (fromPress) { sfx.play('empty'); startReload(now); }
      return;
    }
    lastShot = now;
    ammo[weapon]--;
    flash.fire(d.cls);
    sfx.shot(d.cls);
    hud.crosshair.kick(d.recoil);
    if (weapon === 'rocket') {
      setTimeout(() => { sfx.play('explosion'); registerHit(true); }, 380);
    } else if (Math.random() < 0.55) {
      setTimeout(() => registerHit(Math.random() < 0.25), 40);
    }
    if (ammo[weapon] === 0) setTimeout(() => startReload(performance.now()), 150);
  }

  function registerHit(kill: boolean) {
    hud.crosshair.hit(kill);
    sfx.play(kill ? 'kill' : 'hit');
    score += kill ? 100 : 10;
    if (kill) left = Math.max(0, left - 1);
  }

  function hurt(dmg: number) {
    lastHurt = performance.now();
    if (shield > 0) {
      const absorbed = Math.min(shield, dmg);
      shield -= absorbed;
      dmg -= absorbed;
      hud.vignette.hit('shield');
      sfx.play(shield <= 0 ? 'shieldBreak' : 'shieldHit');
    }
    if (dmg > 0) {
      hp = Math.max(0, hp - dmg);
      hud.vignette.hit('hp');
      sfx.play('hurt');
      navigator.vibrate?.(60);
    }
  }

  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === '1') selectWeapon('pistol');
    if (e.key === '2') selectWeapon('smg');
    if (e.key === '3') selectWeapon('rocket');
    if (e.key === 'r' || e.key === 'R') startReload(performance.now());
    if (e.key === 'a' || e.key === 'A') hud.aim.el.dispatchEvent(new PointerEvent('pointerdown'));
    if (e.code === 'Space') { e.preventDefault(); triggerDown = true; hud.fire.el.setAttribute('data-pressed', ''); tryFire(performance.now(), true); }
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space') { triggerDown = false; hud.fire.el.removeAttribute('data-pressed'); }
  });

  let wasRegen = false;
  let lastT = performance.now();
  const loop = (now: number) => {
    const dt = (now - lastT) / 1000;
    lastT = now;
    if (triggerDown) tryFire(now, false);

    // reload selesai
    if (reloadUntil && now >= reloadUntil) {
      ammo[weapon] = WEAPONS[weapon].magazine;
      reloadUntil = 0;
    }
    const reloading = reloadUntil > now;
    const p = reloading ? (now - reloadStart) / (reloadUntil - reloadStart) : 0;

    // perisai pulih
    const regen = now - lastHurt > PLAYER.shieldRegenDelayMs && shield < PLAYER.maxShield;
    if (regen) shield = Math.min(PLAYER.maxShield, shield + PLAYER.shieldRegenPerSec * dt);
    if (wasRegen && shield >= PLAYER.maxShield) sfx.play('shieldUp');
    wasRegen = regen;

    // HUD
    const d = WEAPONS[weapon];
    hud.vitals.set(hp, PLAYER.maxHp, shield, PLAYER.maxShield, regen);
    hud.vignette.setCritical(hud.vitals.hpState === 'critical');
    hud.score.set(score);
    hud.wave.set(3, left);
    hud.weapons.setActive(weapon);
    for (const k of DEMO) {
      hud.weapons.setAmmo(k, ammo[k], k === weapon && reloading ? 'reloading' : ammo[k] === 0 ? 'empty' : 'ready');
    }
    const mag = ammo[weapon];
    hud.ammo.set(mag, d.magazine, reloading ? 'reloading' : mag === 0 ? 'empty' : mag <= Math.ceil(d.magazine * 0.25) ? 'low' : 'ok');
    hud.fire.setState(reloading ? 'reloading' : mag === 0 ? 'empty' : d.fireMode === 'auto' ? 'auto' : 'semi');
    hud.fire.setReloadProgress(p);
    hud.crosshair.setReload(reloading ? p : null);

    // panah musuh palsu yang berputar pelan
    const tt = now / 1000;
    hud.arrows.set([
      { angle: tt * 0.4 },
      { angle: Math.PI * 0.8 + Math.sin(tt) * 0.3, attacking: true },
      { angle: -Math.PI / 2 + Math.cos(tt * 0.7) * 0.5 },
    ]);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

const route = () => (location.hash === '#demo' ? demo() : gallery());
addEventListener('hashchange', () => location.reload());
route();
