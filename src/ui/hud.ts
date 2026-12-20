// Primitif HUD. DOM murni, tanpa framework. Setiap komponen punya satu elemen root
// dan metode set*() yang aman dipanggil tiap frame (hanya menyentuh DOM bila nilai berubah).
import { icons } from './icons';
import type { GearId, WeaponClass, WeaponId } from '../data/balance';
import { CLASS_LABEL, GEAR, WEAPONS } from '../data/balance';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html) el.innerHTML = html;
  return el;
};

/** Mainkan ulang animasi CSS yang dipicu oleh atribut data-*. */
export function retrigger(el: Element, attr: string) {
  el.removeAttribute(attr);
  void (el as HTMLElement).offsetWidth;
  el.setAttribute(attr, '');
}

const setVar = (el: HTMLElement, name: string, v: number) => {
  const s = v.toFixed(3);
  if (el.style.getPropertyValue(name) !== s) el.style.setProperty(name, s);
};

// ---------------------------------------------------------------- Vitals
export type HpState = 'ok' | 'low' | 'critical';
export type ShieldState = 'ok' | 'recharging' | 'broken';

export class Vitals {
  readonly el = h('div', 'vitals scrim');
  private hpRow: HTMLElement;
  private shRow: HTMLElement;
  private hpNum: HTMLElement;
  private shNum: HTMLElement;

  constructor() {
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', 'Kondisi');
    this.shRow = this.row('shield', 'Perisai');
    this.hpRow = this.row('hp', 'Darah');
    this.shNum = this.shRow.querySelector('.vital__num')!;
    this.hpNum = this.hpRow.querySelector('.vital__num')!;
    this.el.append(this.shRow, this.hpRow);
  }

  private row(kind: 'hp' | 'shield', label: string) {
    const r = h('div', `vital vital--${kind}`);
    r.innerHTML =
      (kind === 'hp' ? icons.health : icons.shield) +
      `<div class="bar" role="meter" aria-label="${label}" aria-valuemin="0"><div class="bar__ghost"></div><div class="bar__fill"></div></div>` +
      `<span class="vital__num"></span>`;
    return r;
  }

  set(hp: number, maxHp: number, shield: number, maxShield: number, recharging = false) {
    this.fill(this.hpRow, this.hpNum, hp, maxHp);
    this.fill(this.shRow, this.shNum, shield, maxShield);
    const r = hp / maxHp;
    this.hpRow.dataset.state = r <= 0.15 ? 'critical' : r <= 0.35 ? 'low' : 'ok';
    this.shRow.dataset.state = shield <= 0 && !recharging ? 'broken' : recharging ? 'recharging' : 'ok';
  }

  get hpState(): HpState {
    return (this.hpRow.dataset.state as HpState) ?? 'ok';
  }

  private fill(row: HTMLElement, num: HTMLElement, v: number, max: number) {
    const ratio = Math.max(0, Math.min(1, v / max));
    const bar = row.querySelector<HTMLElement>('.bar')!;
    setVar(row.querySelector<HTMLElement>('.bar__fill')!, '--v', ratio);
    setVar(row.querySelector<HTMLElement>('.bar__ghost')!, '--v', ratio);
    const txt = String(Math.ceil(v));
    if (num.textContent !== txt) {
      num.textContent = txt;
      bar.setAttribute('aria-valuenow', txt);
      bar.setAttribute('aria-valuemax', String(max));
    }
  }
}

// ---------------------------------------------------------------- Crosshair
const line = (x1: number, y1: number, x2: number, y2: number) =>
  `<line class="o" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line class="n" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const ticks = (len: number) =>
  `<g class="tick t">${line(0, -3, 0, -3 - len)}</g><g class="tick b">${line(0, 3, 0, 3 + len)}</g>` +
  `<g class="tick l">${line(-3, 0, -3 - len, 0)}</g><g class="tick r">${line(3, 0, 3 + len, 0)}</g>`;
const dot = (r: number) => `<circle class="dot-o" r="${r + 1.2}"/><circle class="dot-n" r="${r}"/>`;
const hitmark = `<g class="hitmark">${line(6, 6, 11, 11)}${line(-6, 6, -11, 11)}${line(6, -6, 11, -11)}${line(-6, -6, -11, -11)}</g>`;
const reloadArc =
  `<g class="reload-arc" transform="rotate(-90)"><circle class="o" r="20"/>` +
  `<circle class="n" r="20" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></g>`;

const brackets = (x: number, y: number) => {
  const d = `M-${x} -${y - 5}v-5h5M${x} -${y - 5}v-5h-5M-${x} ${y - 5}v5h5M${x} ${y - 5}v5h-5`;
  return `<path class="o" d="${d}"/><path class="n" d="${d}"/>`;
};
const CROSSHAIRS: Record<WeaponClass, string> = {
  pistol: ticks(6) + dot(1.6),
  smg: `<circle class="o ring" r="10"/><circle class="n ring" r="10"/>` + ticks(4) + dot(1.3),
  rifle: ticks(5) + `<circle class="o" r="3.4"/><circle class="n" r="3.4"/>` + dot(1),
  marksman: line(-18, 0, -6, 0) + line(6, 0, 18, 0) + line(0, 6, 0, 18) + `<circle class="o" r="15"/><circle class="n" r="15"/>` + dot(1.1),
  shotgun: `<circle class="o ring" r="14"/><circle class="n ring" r="14"/>` + dot(1.6),
  lmg: `<circle class="o ring" r="11"/><circle class="n ring" r="11"/>` + ticks(6) + brackets(16, 16) + dot(1.4),
  rocket:
    `<path class="o" d="M-12 -7v-5h5M12 -7v-5h-5M-12 7v5h5M12 7v5h-5"/>` +
    `<path class="n" d="M-12 -7v-5h5M12 -7v-5h-5M-12 7v5h5M12 7v5h-5"/>` +
    line(-4, 17, 4, 17) + line(-2.5, 21, 2.5, 21) + dot(1.8),
};

export class Crosshair {
  readonly el = h('div', 'crosshair');
  private svg!: SVGSVGElement;
  private kickTimer = 0;

  constructor(weapon: WeaponClass = 'pistol') {
    this.el.setAttribute('aria-hidden', 'true');
    this.setWeapon(weapon);
  }

  setWeapon(w: WeaponClass) {
    this.el.dataset.weapon = w;
    this.el.innerHTML = `<svg viewBox="-24 -24 48 48">${CROSSHAIRS[w]}${hitmark}${reloadArc}</svg>`;
    this.svg = this.el.querySelector('svg')!;
  }

  /** Sebaran dalam piksel layar (dari derajat sebar × piksel per derajat). */
  setSpread(px: number) {
    this.el.style.setProperty('--gap', `${Math.max(2, px)}px`);
    this.svg.querySelectorAll<SVGCircleElement>('.ring').forEach((c) => c.setAttribute('r', String(Math.max(6, 6 + px))));
  }

  kick(px = 5) {
    this.el.style.setProperty('--kick', `${px}px`);
    clearTimeout(this.kickTimer);
    this.kickTimer = window.setTimeout(() => this.el.style.setProperty('--kick', '0px'), 70);
  }

  hit(kill = false) {
    this.el.removeAttribute(kill ? 'data-hit' : 'data-kill');
    retrigger(this.el, kill ? 'data-kill' : 'data-hit');
  }

  setTarget(on: boolean) {
    this.el.toggleAttribute('data-target', on);
  }

  setAim(on: boolean) {
    this.el.toggleAttribute('data-aim', on);
  }

  /** p = 0..1 selama reload, null bila tidak reload. */
  setReload(p: number | null) {
    this.el.toggleAttribute('data-reloading', p !== null);
    if (p !== null) this.svg.querySelector('.reload-arc .n')!.setAttribute('stroke-dashoffset', String(1 - p));
  }
}

// ---------------------------------------------------------------- Weapon switcher
export type WeaponState = 'ready' | 'reloading' | 'empty';

export class WeaponSwitcher {
  readonly el = h('div', 'weapons scrim');
  private btns = new Map<WeaponId, HTMLButtonElement>();
  private slots: WeaponId[] = [];
  readonly gearBtn = h('button', 'hbtn weapon weapon--gear');
  private gear: GearId = 'frag';

  constructor(private onSelect: (w: WeaponId) => void, private onGear: () => void = () => {}) {
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', 'Senjata');
    this.gearBtn.type = 'button';
    this.gearBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onGear();
    });
    this.gearBtn.addEventListener('click', (e) => {
      if (e.detail === 0) this.onGear();
    });
    this.setSlots(['smg', 'pistol'], 'frag');
  }

  /** Bangun ulang tombol dari senjata yang dibawa. Nama tombol: angka slot, nama senjata, kelas. */
  setSlots(slots: WeaponId[], gear: GearId | null) {
    if (slots.join() === this.slots.join() && gear === (this.gearBtn.isConnected ? this.gear : null)) return;
    this.slots = [...slots];
    this.btns.clear();
    this.el.replaceChildren();
    slots.forEach((w, i) => {
      const def = WEAPONS[w];
      const b = h('button', 'hbtn weapon', `<span class="weapon__key">${i + 1}</span>${icons[def.cls]}<span class="weapon__ammo"><i></i></span>`);
      b.type = 'button';
      b.dataset.weapon = w;
      b.dataset.cls = def.cls;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onSelect(w);
      });
      b.addEventListener('click', (e) => {
        if (e.detail === 0) this.onSelect(w); // keyboard
      });
      this.btns.set(w, b);
      this.el.append(b);
    });
    if (gear) {
      this.gear = gear;
      // nama dari teks (tanpa aria-label), supaya angka yang terlihat ikut di nama tombol (WCAG 2.5.3)
      this.gearBtn.innerHTML = `<span class="weapon__key">G</span>${icons[gear]}<span class="sr-only"> ${GEAR[gear].label}, sisa </span><span class="weapon__count"></span>`;
      this.gearBtn.dataset.gear = gear;
      this.el.append(this.gearBtn);
      this.setGear(GEAR[gear].perGame);
    }
  }

  setActive(w: WeaponId) {
    this.btns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === w)));
  }

  setAmmo(w: WeaponId, mag: number, state: WeaponState) {
    const b = this.btns.get(w);
    if (!b) return;
    const def = WEAPONS[w];
    setVar(b.querySelector<HTMLElement>('.weapon__ammo i')!, '--v', mag / def.magazine);
    b.dataset.state = state;
    const extra = state === 'reloading' ? ', mengisi ulang' : state === 'empty' ? ', kosong' : '';
    // nama diawali angka yang terlihat di tombol (WCAG 2.5.3: label in name)
    b.setAttribute('aria-label', `${this.slots.indexOf(w) + 1} ${def.label} ${CLASS_LABEL[def.cls]}, amunisi ${mag} dari ${def.magazine}${extra}`);
  }

  setGear(left: number) {
    this.gearBtn.querySelector('.weapon__count')!.textContent = String(left);
    this.gearBtn.dataset.state = left > 0 ? 'ready' : 'empty';
  }
}

// ---------------------------------------------------------------- Fire / Aim
export type FireState = 'semi' | 'auto' | 'reloading' | 'empty';

export class FireButton {
  readonly el = h('button', 'hbtn fire', icons.fire);

  constructor(onPress: (down: boolean) => void) {
    this.el.type = 'button';
    this.el.setAttribute('aria-label', 'Tembak');
    const down = (e: Event) => {
      e.preventDefault();
      this.el.setAttribute('data-pressed', '');
      onPress(true);
    };
    const up = () => {
      if (!this.el.hasAttribute('data-pressed')) return;
      this.el.removeAttribute('data-pressed');
      onPress(false);
    };
    this.el.addEventListener('pointerdown', (e) => {
      this.el.setPointerCapture(e.pointerId);
      down(e);
    });
    this.el.addEventListener('pointerup', up);
    this.el.addEventListener('pointercancel', up);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setState(s: FireState) {
    this.el.dataset.state = s;
  }

  setReloadProgress(p: number) {
    this.el.style.setProperty('--p', p.toFixed(3));
  }
}

export class AimButton {
  readonly el = h('button', 'hbtn aim', icons.aim);
  private on = false;

  constructor(onToggle: (on: boolean) => void) {
    this.el.type = 'button';
    this.el.setAttribute('aria-label', 'Bidik');
    this.el.setAttribute('aria-pressed', 'false');
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.set(!this.on);
      onToggle(this.on);
    });
  }

  set(on: boolean) {
    this.on = on;
    this.el.setAttribute('aria-pressed', String(on));
  }
}

// ---------------------------------------------------------------- Ammo, wave, score
export class AmmoCounter {
  readonly el = h('div', 'ammo scrim', '<span class="ammo__mag"></span><span class="ammo__max"></span><span class="ammo__status"></span>');

  set(mag: number, max: number, state: 'ok' | 'low' | 'empty' | 'reloading') {
    this.el.querySelector('.ammo__mag')!.textContent = String(mag);
    this.el.querySelector('.ammo__max')!.textContent = `/ ${max}`;
    this.el.querySelector('.ammo__status')!.textContent = state === 'reloading' ? 'ISI ULANG' : state === 'empty' ? 'KOSONG' : '';
    this.el.dataset.state = state;
  }
}

export class WavePill {
  readonly el = h('div', 'wave scrim', '<div class="wave__label">Gelombang</div><div class="wave__num"></div><div class="wave__left"></div>');

  constructor() {
    this.el.setAttribute('role', 'status');
  }

  set(n: number, left: number, boss = false) {
    this.el.querySelector('.wave__label')!.textContent = boss ? 'Boss' : 'Gelombang';
    this.el.querySelector('.wave__num')!.textContent = String(n);
    this.el.querySelector('.wave__left')!.textContent = `${left} musuh`;
    this.el.toggleAttribute('data-boss', boss);
  }

  /** Mode bareng teman: label bebas (mis. sisa waktu). */
  setText(label: string, num: string, sub: string) {
    this.el.querySelector('.wave__label')!.textContent = label;
    this.el.querySelector('.wave__num')!.textContent = num;
    this.el.querySelector('.wave__left')!.textContent = sub;
    this.el.removeAttribute('data-boss');
  }
}

export class Score {
  readonly el = h('div', 'score scrim', '<div class="wave__label">Skor</div><div class="score__num">0</div>');

  set(v: number, label = 'Skor') {
    this.el.querySelector('.wave__label')!.textContent = label;
    this.el.querySelector('.score__num')!.textContent = v.toLocaleString('id-ID');
  }
}

// ---------------------------------------------------------------- Edge arrows
export interface EdgeTarget {
  /** arah ke musuh di bidang layar, radian, 0 = kanan, searah jarum jam */
  angle: number;
  attacking?: boolean;
}

const ARROW = `<svg viewBox="-14 -14 28 28"><path class="o" d="M13 0L-8 -11L-4 0L-8 11Z"/><path class="n" d="M10 0L-6 -8.5L-3 0L-6 8.5Z"/></svg>`;

export class EdgeArrows {
  readonly el = h('div');
  private pool: HTMLElement[] = [];

  constructor() {
    this.el.setAttribute('aria-hidden', 'true');
  }

  set(targets: EdgeTarget[]) {
    const w = window.innerWidth, hgt = window.innerHeight;
    const m = 34; // jarak dari tepi
    while (this.pool.length < targets.length) {
      const a = h('div', 'edge-arrow', ARROW);
      this.pool.push(a);
      this.el.append(a);
    }
    this.pool.forEach((a, i) => {
      const t = targets[i];
      a.style.opacity = t ? '1' : '0';
      if (!t) return;
      // proyeksikan arah ke kotak tepi layar
      const cx = w / 2, cy = hgt / 2;
      const dx = Math.cos(t.angle), dy = Math.sin(t.angle);
      const sx = (cx - m) / Math.abs(dx || 1e-6), sy = (cy - m) / Math.abs(dy || 1e-6);
      const s = Math.min(sx, sy);
      a.style.left = `${cx + dx * s}px`;
      a.style.top = `${cy + dy * s}px`;
      a.style.setProperty('--angle', `${t.angle}rad`);
      a.toggleAttribute('data-attacking', !!t.attacking);
    });
  }
}

// ---------------------------------------------------------------- Vignette
export class DamageVignette {
  readonly hp = h('div', 'vignette');
  readonly shield = h('div', 'vignette vignette--shield');

  hit(kind: 'hp' | 'shield') {
    retrigger(kind === 'hp' ? this.hp : this.shield, 'data-hit');
  }

  setCritical(on: boolean) {
    this.hp.toggleAttribute('data-critical', on);
  }
}

// ---------------------------------------------------------------- Boss bar & banner
export class BossBar {
  readonly el = h('div', 'bossbar scrim', '<div class="bossbar__name"></div><div class="bar" role="meter" aria-valuemin="0"><div class="bar__ghost"></div><div class="bar__fill"></div></div>');

  constructor() {
    this.el.hidden = true;
  }

  show(name: string) {
    this.el.querySelector('.bossbar__name')!.textContent = name;
    this.el.querySelector('.bar')!.setAttribute('aria-label', `Darah ${name}`);
    this.el.hidden = false;
  }

  set(hp: number, max: number) {
    const r = Math.max(0, Math.min(1, hp / max));
    setVar(this.el.querySelector<HTMLElement>('.bar__fill')!, '--v', r);
    setVar(this.el.querySelector<HTMLElement>('.bar__ghost')!, '--v', r);
    this.el.querySelector('.bar')!.setAttribute('aria-valuenow', String(Math.ceil(r * 100)));
    this.el.querySelector('.bar')!.setAttribute('aria-valuemax', '100');
  }

  hide() {
    this.el.hidden = true;
  }
}

export class Banner {
  readonly el = h('div', 'banner', '<div class="banner__title"></div><div class="banner__sub"></div>');
  private timer = 0;

  constructor() {
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
  }

  show(title: string, sub = '', kind: 'info' | 'boss' | 'clear' = 'info', ms = 2200) {
    this.el.querySelector('.banner__title')!.textContent = title;
    this.el.querySelector('.banner__sub')!.textContent = sub;
    this.el.dataset.kind = kind;
    retrigger(this.el, 'data-show');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.removeAttribute('data-show'), ms);
  }
}

// ---------------------------------------------------------------- Efek layar granat
/** Kilat (layar memutih) dan asap (kabut di tepi). "Kurangi kilat terang" meredupkan putihnya. */
export class ScreenFx {
  readonly flashEl = h('div', 'sfx-flash');
  readonly smokeEl = h('div', 'sfx-smoke');
  private t1 = 0;
  private t2 = 0;

  constructor() {
    this.flashEl.setAttribute('aria-hidden', 'true');
    this.smokeEl.setAttribute('aria-hidden', 'true');
  }

  flash(ms: number) {
    this.flashEl.style.setProperty('--ms', `${ms}ms`);
    retrigger(this.flashEl, 'data-on');
    clearTimeout(this.t1);
    this.t1 = window.setTimeout(() => this.flashEl.removeAttribute('data-on'), ms);
  }

  smoke(ms: number) {
    this.smokeEl.style.setProperty('--ms', `${ms}ms`);
    retrigger(this.smokeEl, 'data-on');
    clearTimeout(this.t2);
    this.t2 = window.setTimeout(() => this.smokeEl.removeAttribute('data-on'), ms);
  }

  clear() {
    this.flashEl.removeAttribute('data-on');
    this.smokeEl.removeAttribute('data-on');
  }
}

// ---------------------------------------------------------------- Pilihan power-up
export interface PowerCard { id: string; label: string; level: number; text: string }

/** Tiga kartu setelah boss tumbang. Game berhenti sampai satu dipilih (ketuk atau tombol 1-3). */
export class PowerPicker {
  readonly el = h('div', 'powers');

  constructor() {
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Pilih power-up');
    this.el.hidden = true;
  }

  offer(cards: PowerCard[], pick: (id: string) => void) {
    this.el.replaceChildren();
    const title = h('h2', 'powers__title', 'Pilih satu power-up');
    const row = h('div', 'powers__row');
    cards.forEach((c, i) => {
      // nama tombol dari teksnya sendiri (spasi antar-bagian tidak tampil di tata letak grid)
      const b = h('button', 'power', `<span class="power__key">${i + 1}</span> <span class="power__name">${c.label}</span> ` +
        `<span class="power__lvl">Level ${['', 'I', 'II', 'III'][c.level]}</span> <span class="power__text">${c.text}</span>`);
      b.type = 'button';
      b.dataset.power = c.id;
      b.addEventListener('click', () => pick(c.id));
      row.append(b);
    });
    this.el.append(title, row);
    this.el.hidden = false;
    row.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }

  hide() {
    this.el.hidden = true;
    this.el.replaceChildren();
  }
}

// ---------------------------------------------------------------- Komposisi lengkap
export interface HudCallbacks {
  onFire: (down: boolean) => void;
  onAim: (on: boolean) => void;
  onWeapon: (w: WeaponId) => void;
  onGear?: () => void;
  onPause: () => void;
}

export class Hud {
  readonly el = h('div', 'hud');
  readonly vitals = new Vitals();
  readonly wave = new WavePill();
  readonly score = new Score();
  readonly crosshair = new Crosshair();
  readonly arrows = new EdgeArrows();
  readonly weapons: WeaponSwitcher;
  readonly fire: FireButton;
  readonly aim: AimButton;
  readonly ammo = new AmmoCounter();
  readonly vignette = new DamageVignette();
  readonly boss = new BossBar();
  readonly banner = new Banner();
  readonly screenFx = new ScreenFx();
  readonly powers = new PowerPicker();
  readonly pause: HTMLButtonElement;

  constructor(cb: HudCallbacks) {
    this.weapons = new WeaponSwitcher(cb.onWeapon, cb.onGear);
    this.fire = new FireButton(cb.onFire);
    this.aim = new AimButton(cb.onAim);
    this.pause = h('button', 'hbtn hbtn--icon scrim', icons.pause);
    this.pause.type = 'button';
    this.pause.setAttribute('aria-label', 'Jeda');
    this.pause.addEventListener('click', cb.onPause);

    const top = h('div', 'hud-top');
    const right = h('div');
    right.append(this.score.el, this.pause);
    top.append(this.vitals.el, this.wave.el, right);

    const trigger = h('div', 'hud-trigger');
    trigger.append(this.ammo.el, this.aim.el, this.fire.el);
    const bottom = h('div', 'hud-bottom');
    bottom.append(this.weapons.el, trigger);

    const mid = h('div', 'hud-mid');
    mid.append(this.boss.el, this.banner.el);
    this.el.append(
      this.vignette.shield, this.vignette.hp, this.screenFx.smokeEl, this.arrows.el, this.crosshair.el, top, mid, bottom,
      this.screenFx.flashEl, this.powers.el,
    );
  }

  setHand(hand: 'left' | 'right') {
    this.el.dataset.hand = hand;
  }
}
