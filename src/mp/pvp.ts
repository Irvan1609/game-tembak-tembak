// Permainan bareng teman di sisi satu HP: kamera belakang + deteksi orang + senjata.
// Penembak memutuskan "siapa yang kena" dari kotak orang di bidikan dan warna bajunya,
// lalu melapor ke host; host yang menghitung damage dan tag.
import { WEAPONS, PLAYER, type WeaponClass } from '../data/balance';
import { Arsenal } from '../game/weapons';
import type { Hud } from '../ui/hud';
import type { MuzzleFlash } from '../fx/muzzle-flash';
import type { sfx as Sfx } from '../audio/sfx';
import { impact } from '../platform/haptics';
import { signatureFromPixels, type ColorSig } from './color-sig';
import { assign, bearingOf, ID, type Identity, type Memory, type Sighting } from './identify';
import type { Detector, Person } from './detector';
import type { LobbyPlayer, MatchEvent, MatchSnap, PlayerSnap } from './protocol';

const DETECT_MIN_GAP_MS = 100;
/** Jeda antar-deteksi minimal sekian kali durasi deteksi terakhir: HP lambat tidak kepanasan dan
 * prosesornya tetap tersisa untuk video kamera (deteksi sendiri jalan di worker). */
const DETECT_LOAD_FACTOR = 1.5;
/** Kotak orang dianggap masih ada sebentar setelah hilang dari deteksi (deteksi kadang berkedip). */
const PERSON_HOLD_MS = 250;
const HEAD_FRAC = 0.18;
const TOL_PX: Record<WeaponClass, number> = { pistol: 8, smg: 10, rocket: 60 };
const HINT_GAP_MS = 1500;

export interface PvpDeps {
  video: HTMLVideoElement;
  hud: Hud;
  flash: MuzzleFlash;
  sfx: typeof Sfx;
  detector: Detector;
  selfId: () => string;
  players: () => LobbyPlayer[];
  names: () => Record<string, string>;
  reportHit: (target: string, weapon: WeaponClass, head: boolean) => void;
  /** Arah kompas HP ini (derajat), null bila tidak ada. */
  heading: () => number | null;
  sendHeading: (h: number | null) => void;
  /** FOV sisi panjang kamera (pengaturan "Lebar pandang kamera"). */
  fovDeg: () => number;
}

const IDENTIFY_EVERY_MS = 300;

interface Shot { x: number; y: number }

export class PvpGame {
  readonly overlay = document.createElement('canvas');
  readonly center = document.createElement('div');
  readonly feed = document.createElement('ol');
  private hint = document.createElement('div');
  private ctx: CanvasRenderingContext2D;
  private sample = document.createElement('canvas');
  private sctx: CanvasRenderingContext2D;
  private arsenal = new Arsenal();
  private trigger = false;
  private fresh = false;
  private aim = false;
  private zoom = 1;
  private raf = 0;
  private lastFrame = performance.now();
  private lastDetect = 0;
  private detectCost = 0;
  private detecting = false;
  private people: Person[] = [];
  private peopleAt = 0;
  private snap: MatchSnap | null = null;
  private snapAt = 0;
  private lastHint = 0;
  /** Ingatan arah per pemain, dari sudut pandang HP ini. */
  private memory = new Map<string, Memory>();
  private ids = new Map<Person, { id: Identity; bearing: number | null }>();
  private lastIdentify = 0;
  private dpr = 1;
  private running = false;
  stats = { shots: 0, hits: 0 };

  constructor(private d: PvpDeps) {
    this.overlay.className = 'mp-overlay';
    this.overlay.setAttribute('aria-hidden', 'true');
    this.ctx = this.overlay.getContext('2d')!;
    this.sample.width = this.sample.height = 16;
    this.sctx = this.sample.getContext('2d', { willReadFrequently: true })!;
    this.center.className = 'mp-center';
    this.center.setAttribute('role', 'status');
    this.center.setAttribute('aria-live', 'assertive');
    this.feed.className = 'mp-feed';
    this.feed.setAttribute('aria-label', 'Kejadian');
    this.hint.className = 'mp-hint';
    this.hint.setAttribute('role', 'status');
    d.hud.el.append(this.feed, this.center, this.hint);
    d.hud.el.dataset.mode = 'mp';
    this.resize();
    addEventListener('resize', this.resize);
  }

  private resize = () => {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.overlay.width = Math.round(innerWidth * this.dpr);
    this.overlay.height = Math.round(innerHeight * this.dpr);
  };

  start() {
    const h = this.d.hud;
    h.boss.hide();
    h.arrows.set([]);
    h.aim.set(false);
    h.crosshair.setAim(false);
    h.crosshair.setWeapon('pistol');
    this.arsenal = new Arsenal();
    this.aim = false;
    this.trigger = this.fresh = false;
    this.people = [];
    this.memory.clear();
    this.ids.clear();
    this.stats = { shots: 0, hits: 0 };
    this.feed.replaceChildren();
    this.running = true;
    this.lastFrame = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.trigger = false;
    this.d.video.style.transform = '';
    this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    this.center.textContent = '';
    this.center.removeAttribute('data-kind');
    document.body.removeAttribute('data-down');
  }

  dispose() {
    this.stop();
    removeEventListener('resize', this.resize);
    this.overlay.remove();
    this.feed.remove();
    this.center.remove();
    this.hint.remove();
    delete this.d.hud.el.dataset.mode;
  }

  // ------------------------------------------------------------------ input
  setTrigger(down: boolean) {
    if (down && !this.trigger) this.fresh = true;
    this.trigger = down;
  }
  setAim(on: boolean) {
    this.aim = on;
    this.d.hud.crosshair.setAim(on);
    this.d.sfx.play('aim');
  }
  selectWeapon(w: WeaponClass) {
    if (!this.arsenal.select(w)) return;
    this.d.hud.crosshair.setWeapon(w);
    this.d.hud.crosshair.setAim(this.aim);
    this.d.sfx.play('switch');
    impact('light');
  }
  cycleWeapon() {
    const o: WeaponClass[] = ['pistol', 'smg', 'rocket'];
    this.selectWeapon(o[(o.indexOf(this.arsenal.active) + 1) % o.length]);
  }
  reload() {
    if (this.arsenal.reload(performance.now())) this.d.sfx.play('reload');
  }

  // ------------------------------------------------------------------ dari host
  setState(s: MatchSnap) {
    this.snap = s;
    this.snapAt = performance.now();
  }

  private me(): PlayerSnap | undefined {
    return this.snap?.players.find((p) => p.id === this.d.selfId());
  }

  private name(id: string) {
    return this.d.names()[id] ?? 'Pemain';
  }

  onEvents(list: MatchEvent[]) {
    const self = this.d.selfId(), h = this.d.hud, sfx = this.d.sfx;
    for (const e of list) {
      switch (e.kind) {
        case 'go':
          h.banner.show('Mulai!', 'Bidik temanmu, tekan tembak', 'info', 1400);
          sfx.play('shieldUp');
          impact('medium');
          break;
        case 'hit':
          if (e.target === self) {
            h.vignette.hit(e.shieldBroke || (this.me()?.shield ?? 0) <= 0 ? 'hp' : 'shield');
            sfx.play(e.shieldBroke ? 'shieldBreak' : (this.me()?.shield ?? 0) > 0 ? 'shieldHit' : 'hurt');
            impact('medium');
          }
          break;
        case 'tag':
          this.addFeed(`${this.name(e.by)} menumbangkan ${this.name(e.target)}`, e.by === self || e.target === self);
          if (e.by === self) {
            h.crosshair.hit(true);
            sfx.play('kill');
            h.banner.show(`${this.name(e.target)} tumbang`, '+1 tag', 'clear', 1600);
            impact('heavy');
          } else if (e.target === self) {
            sfx.play('explosion');
            impact('heavy');
            this.trigger = false;
          }
          break;
        case 'respawn':
          if (e.id === self) {
            h.banner.show('Kembali ke arena', 'Perisai penuh', 'info', 1400);
            sfx.play('shieldUp');
            this.arsenal = new Arsenal();
            this.d.hud.crosshair.setWeapon('pistol');
          }
          break;
        case 'left':
          this.addFeed(`${this.name(e.id)} keluar`, false);
          break;
      }
    }
  }

  private addFeed(text: string, mine: boolean) {
    const li = document.createElement('li');
    li.textContent = text;
    if (mine) li.dataset.mine = '';
    this.feed.prepend(li);
    while (this.feed.children.length > 4) this.feed.lastElementChild!.remove();
    setTimeout(() => li.remove(), 5000);
  }

  private showHint(text: string) {
    const now = performance.now();
    if (now - this.lastHint < HINT_GAP_MS) return;
    this.lastHint = now;
    this.hint.textContent = text;
    this.hint.removeAttribute('data-show');
    void this.hint.offsetWidth;
    this.hint.setAttribute('data-show', '');
  }

  // ------------------------------------------------------------------ geometri layar ↔ video
  /** Skala dan offset video "object-fit: cover" yang dizoom dari tengah. */
  private cover() {
    const v = this.d.video, W = innerWidth, H = innerHeight;
    const vw = v.videoWidth || W, vh = v.videoHeight || H;
    const s = Math.max(W / vw, H / vh) * this.zoom;
    return { s, vw, vh, ox: (W - vw * s) / 2, oy: (H - vh * s) / 2 };
  }
  private toScreen(p: Person) {
    const c = this.cover();
    return { x: c.ox + p.x * c.vw * c.s, y: c.oy + p.y * c.vh * c.s, w: p.w * c.vw * c.s, h: p.h * c.vh * c.s };
  }

  // ------------------------------------------------------------------ loop
  private loop = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (!this.detecting && now - this.lastDetect >= Math.max(DETECT_MIN_GAP_MS, this.detectCost * DETECT_LOAD_FACTOR)) {
      this.lastDetect = now;
      this.detecting = true;
      const t0 = performance.now();
      this.d.detector.detect(this.d.video, now).then(
        (found) => {
          this.detecting = false;
          this.detectCost = this.detectCost * 0.7 + (performance.now() - t0) * 0.3;
          if (!this.running) return;
          const at = performance.now();
          if (found.length || at - this.peopleAt > PERSON_HOLD_MS) {
            this.people = found;
            if (found.length) this.peopleAt = at;
            this.ids.clear();
            // kenali langsung, supaya label nama dan bidikan tidak berkedip menunggu jadwal berikutnya
            if (found.length) this.identify(at);
          }
        },
        () => {
          this.detecting = false;
          this.people = [];
        },
      );
    }

    if (this.people.length && now - this.lastIdentify >= IDENTIFY_EVERY_MS) this.identify(now);
    this.d.sendHeading(this.d.heading());

    const target = this.aim ? this.arsenal.def.aimZoom : 1;
    this.zoom += (target - this.zoom) * Math.min(1, dt * 14);
    this.d.video.style.transform = this.zoom > 1.001 ? `scale(${this.zoom.toFixed(3)})` : '';

    const me = this.me();
    const canShoot = this.snap?.phase === 'playing' && !!me?.alive;
    if (this.arsenal.tick(now)) this.d.sfx.play('reload');
    if (canShoot && (this.trigger || this.fresh)) {
      const r = this.arsenal.tryFire(now, this.fresh);
      if (r === 'shot') this.fire();
      else if (r === 'empty' && this.fresh) {
        this.d.sfx.play('empty');
        this.reload();
      }
    }
    this.fresh = false;
    this.draw();
    this.syncHud(now, me);
  };

  private spreadPx() {
    const d = this.arsenal.def;
    return (this.aim ? d.aimSpreadDeg : d.spreadDeg) * (innerHeight / 60);
  }

  private fire() {
    const w = this.arsenal.active;
    this.stats.shots++;
    const sp = this.spreadPx();
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * sp;
    const shot: Shot = { x: innerWidth / 2 + Math.cos(a) * r, y: innerHeight / 2 + Math.sin(a) * r };
    this.d.sfx.shot(w);
    this.d.hud.crosshair.kick(w === 'rocket' ? 10 : w === 'smg' ? 3 : 6);
    impact(w === 'rocket' ? 'heavy' : w === 'smg' ? 'light' : 'medium');
    this.d.flash.fire(w, shot);
    if (w === 'rocket') this.d.sfx.play('explosion');

    const hit = this.pick(shot, TOL_PX[w]);
    if (!hit) return;
    if (hit.person.testId) {
      if (this.candidates().some((c) => c.id === hit.person.testId)) this.confirm(hit.person.testId, w, hit.head);
      return;
    }
    // cocokkan ulang semua orang di layar sekarang, lalu ambil hasil untuk orang yang kena
    const now = performance.now();
    this.identify(now);
    const got = this.ids.get(hit.person);
    const m = got?.id ?? { kind: 'none' as const };
    if (m.kind === 'match') {
      if (got?.bearing != null) this.memory.set(m.id, { bearing: got.bearing, at: now });
      this.confirm(m.id, w, hit.head);
    } else if (m.kind === 'ambiguous') this.showHint(`Tidak yakin: ${this.name(m.ids[0])} atau ${this.name(m.ids[1])}?`);
    else this.showHint('Orang ini tidak dikenali sebagai pemain');
  }

  /** Lawan yang masih hidup, dengan warna baju (lobby) dan arah kompas terbaru (host). */
  private candidates() {
    const self = this.d.selfId();
    const snap = new Map(this.snap?.players.map((p) => [p.id, p]));
    return this.d.players()
      .filter((p) => p.id !== self && snap.get(p.id)?.alive)
      .map((p) => ({ id: p.id, sig: p.sig, heading: snap.get(p.id)?.heading ?? null }));
  }

  /** Kenali semua orang di layar; yang sangat yakin memperbarui ingatan arah dan diberi label nama. */
  private identify(now: number) {
    this.lastIdentify = now;
    const v = this.d.video, heading = this.d.heading();
    const sightings: Sighting[] = this.people.map((p, key) => ({
      key,
      seen: p.testSig ?? this.sampleTorso(p),
      bearing: bearingOf(heading, p.x + p.w / 2, v.videoWidth, v.videoHeight, this.d.fovDeg()),
    }));
    const self = this.d.players().find((p) => p.id === this.d.selfId());
    const res = assign(sightings, this.candidates(), this.memory, now, self?.sig ?? null);
    this.ids.clear();
    this.people.forEach((p, key) => {
      const id = p.testId ? ({ kind: 'match', id: p.testId, margin: Infinity } as Identity) : res.get(key) ?? ({ kind: 'none' } as Identity);
      const bearing = sightings[key].bearing;
      this.ids.set(p, { id, bearing });
      if (id.kind === 'match' && id.margin >= ID.sureMargin && bearing !== null) this.memory.set(id.id, { bearing, at: now });
    });
  }

  private confirm(id: string, w: WeaponClass, head: boolean) {
    this.stats.hits++;
    this.d.reportHit(id, w, head);
    this.d.hud.crosshair.hit(false);
    this.d.sfx.play('hit');
  }

  /** Kotak orang di titik tembak; yang terbesar (paling dekat) menang bila bertumpuk. */
  private pick(shot: Shot, tol: number) {
    let best: { person: Person; head: boolean; area: number } | null = null;
    for (const p of this.people) {
      const b = this.toScreen(p);
      if (shot.x < b.x - tol || shot.x > b.x + b.w + tol || shot.y < b.y - tol || shot.y > b.y + b.h + tol) continue;
      const area = b.w * b.h;
      if (!best || area > best.area) best = { person: p, head: shot.y <= b.y + b.h * HEAD_FRAC, area };
    }
    return best;
  }

  /** Warna baju: bagian tengah badan (di bawah kepala, di atas pinggang). */
  private sampleTorso(p: Person): ColorSig | null {
    const v = this.d.video, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    try {
      this.sctx.drawImage(v, (p.x + p.w * 0.3) * vw, (p.y + p.h * 0.25) * vh, p.w * 0.4 * vw, p.h * 0.3 * vh, 0, 0, 16, 16);
      return signatureFromPixels(this.sctx.getImageData(0, 0, 16, 16).data);
    } catch {
      return null;
    }
  }

  // ------------------------------------------------------------------ gambar & HUD
  private draw() {
    const c = this.ctx, dpr = this.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, innerWidth, innerHeight);
    const cs = getComputedStyle(this.overlay);
    const col = cs.getPropertyValue('--c-accent').trim();
    const lock = cs.getPropertyValue('--c-danger').trim() || col;
    const cx = innerWidth / 2, cy = innerHeight / 2;
    let onTarget = false;
    for (const p of this.people) {
      const raw = this.toScreen(p);
      const inside = cx >= raw.x && cx <= raw.x + raw.w && cy >= raw.y && cy <= raw.y + raw.h;
      onTarget ||= inside;
      // orang dekat bisa lebih besar dari layar: bingkai dijepit ke tepi supaya sudutnya terlihat
      const m = 6, x0 = Math.max(m, raw.x), y0 = Math.max(m, raw.y);
      const x1 = Math.min(innerWidth - m, raw.x + raw.w), y1 = Math.min(innerHeight - m, raw.y + raw.h);
      if (x1 <= x0 || y1 <= y0) continue;
      const b = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      const k = Math.min(b.w, b.h) * 0.18;
      c.strokeStyle = inside ? lock : col;
      c.lineWidth = inside ? 3 : 2;
      c.shadowColor = c.strokeStyle;
      c.shadowBlur = 8;
      c.beginPath();
      for (const [x, y, dx, dy] of [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]]) {
        c.moveTo(x + dx * k, y);
        c.lineTo(x, y);
        c.lineTo(x, y + dy * k);
      }
      c.stroke();
      const who = this.ids.get(p)?.id;
      if (who?.kind === 'match' && who.margin >= ID.sureMargin) {
        // label nama di atas bingkai, di atas latar gelap supaya terbaca di langit atau dinding terang
        const text = this.name(who.id), color = c.strokeStyle as string;
        c.font = `700 16px ${cs.getPropertyValue('--font-display')}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const tw = c.measureText(text).width + 20, th = 26;
        const lx = Math.min(innerWidth - tw / 2 - 6, Math.max(tw / 2 + 6, b.x + b.w / 2));
        const ly = Math.max(th / 2 + 6, b.y - th / 2 - 6);
        c.shadowBlur = 0;
        c.fillStyle = `rgb(${cs.getPropertyValue('--c-scrim-rgb').trim()} / ${cs.getPropertyValue('--a-scrim').trim() || 0.8})`;
        c.beginPath();
        c.roundRect(lx - tw / 2, ly - th / 2, tw, th, th / 2);
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = color;
        c.stroke();
        c.fillStyle = color;
        c.fillText(text, lx, ly + 1);
      }
    }
    this.d.hud.crosshair.setTarget(onTarget);
  }

  private syncHud(now: number, me: PlayerSnap | undefined) {
    const h = this.d.hud, s = this.snap;
    const since = now - this.snapAt;
    if (me) h.vitals.set(me.hp, PLAYER.maxHp, me.shield, PLAYER.maxShield, me.shield < PLAYER.maxShield && me.alive);
    h.vignette.setCritical(!!me?.alive && me.hp <= 25);
    const a = this.arsenal, def = a.def, st = a.cur;
    const reloading = a.isReloading(now), p = a.reloadProgress(now);
    h.weapons.setActive(a.active);
    for (const [k, ws] of Object.entries(a.state) as [WeaponClass, typeof st][])
      h.weapons.setAmmo(k, ws.mag, k === a.active && reloading ? 'reloading' : ws.mag === 0 ? 'empty' : 'ready');
    h.ammo.set(st.mag, def.magazine, reloading ? 'reloading' : st.mag === 0 ? 'empty' : st.mag <= Math.ceil(def.magazine * 0.25) ? 'low' : 'ok');
    h.fire.setState(reloading ? 'reloading' : st.mag === 0 ? 'empty' : def.fireMode === 'auto' ? 'auto' : 'semi');
    h.fire.setReloadProgress(p);
    h.crosshair.setReload(reloading ? p : null);
    h.crosshair.setSpread(this.spreadPx() + 2);

    if (s) {
      const remain = Math.max(0, s.remainingMs - (s.phase === 'playing' ? since : 0));
      const mm = Math.floor(remain / 60000), ss = Math.floor((remain % 60000) / 1000);
      const ranked = [...s.players].sort((x, y) => y.tags - x.tags || x.downs - y.downs);
      const rank = ranked.findIndex((x) => x.id === me?.id) + 1;
      h.wave.setText('Sisa waktu', `${mm}:${String(ss).padStart(2, '0')}`, rank ? `peringkat ${rank} dari ${ranked.length}` : '');
      h.score.set(me?.tags ?? 0, 'Tag');
    }

    // pesan tengah: hitung mundur atau tumbang
    let text = '', kind = '';
    if (s?.phase === 'countdown') {
      text = String(Math.max(1, Math.ceil((s.startsInMs - since) / 1000)));
      kind = 'count';
    } else if (me && !me.alive) {
      const sec = Math.max(1, Math.ceil((me.respawnInMs - since) / 1000));
      text = `Tumbang · kembali dalam ${sec}`;
      kind = 'down';
    } else if (me && me.protectedMs - since > 0) {
      text = 'Terlindungi';
      kind = 'protect';
    }
    document.body.toggleAttribute('data-down', kind === 'down');
    if (this.center.textContent !== text) this.center.textContent = text;
    if (kind) this.center.dataset.kind = kind;
    else this.center.removeAttribute('data-kind');
  }

  /** Untuk tes e2e. */
  get debug() {
    return {
      people: this.people, arsenal: this.arsenal, snap: this.snap, weapon: WEAPONS[this.arsenal.active].id,
      memory: Object.fromEntries(this.memory),
      labels: this.people.map((p) => { const r = this.ids.get(p)?.id; return r?.kind === 'match' ? r.id : r?.kind ?? null; }),
    };
  }
}
