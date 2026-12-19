// Satu run mode Solo: dunia 3D di sekitar pemain (pemain di titik 0,0,0, tidak berjalan),
// drone yang muncul bergelombang, boss berganti-ganti, power-up, senjata, granat, peluru musuh,
// ledakan, dan sinkronisasi HUD.
//
// Waktu game (`time`, ms) hanya maju saat tidak dijeda; semua timer memakai waktu ini.
import {
  DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, Quaternion, Ray, Scene, Vector3, WebGLRenderer,
  type Mesh, type MeshStandardMaterial, type Object3D,
} from 'three';
import { GEAR, PLAYER, WEAPONS, type GearId, type Loadout, type WeaponId } from '../data/balance';
import {
  BOLT, BOSSES, ENEMIES, offerPowers, POWERS, type BossDef, type BossId, type EnemyDef, type EnemyKind, type PowerId,
} from './defs';
import { bossHp, makeWave, overchargeMult, shuffleBosses, type WaveDef } from './waves';
import { rng, type Rng } from './rng';
import { Arsenal } from './weapons';
import { boltMesh, buildDrone, rocketMesh, type DroneModel } from '../render/meshes';
import { Effects } from '../render/effects';
import type { Palette } from '../render/palette';
import type { Hud, EdgeTarget } from '../ui/hud';
import type { MuzzleFlash } from '../fx/muzzle-flash';
import type { Sfx } from '../audio/sfx';
import { impact } from '../platform/haptics';

const FIXED = 1 / 60;
const MAX_RANGE = 60;
const SPAWN_ANIM = 0.7; // detik
const INTERMISSION_MS = 3200;
const FIRST_WAVE_DELAY_MS = 1800;
const MAX_ARROWS = 6;
const DEG = Math.PI / 180;

type Mode = 'move' | 'tele' | 'dash' | 'back' | 'cloak';

interface Enemy {
  id: number;
  def: EnemyDef;
  boss?: BossDef;
  /** Pecahan Pemecah: tidak pecah lagi. */
  mini: boolean;
  model: DroneModel;
  pos: Vector3;
  hp: number;
  maxHp: number;
  speedMult: number;
  scale: number;
  age: number; // detik sejak muncul
  fireAt: number; // ms game
  telegraphUntil: number; // ms game; >0 = sedang ancang-ancang menembak
  orbitDir: number;
  phase: number;
  hitFlash: number;
  nextSummon: number;
  /** Lumpuh (granat kilat / power-up kejut): diam, tidak menembak. */
  stunUntil: number;
  /** Pola gerak khusus (penyeruduk, boss Bayangan/Penyeruduk Raksasa). */
  mode: Mode;
  modeUntil: number;
  dashDir: Vector3;
  burstLeft: number;
  nextBurst: number;
  dead: boolean;
}

interface Bolt { obj: Object3D; pos: Vector3; vel: Vector3; dmg: number; radius: number; alive: boolean }
interface Rocket { obj: Object3D; pos: Vector3; dir: Vector3; traveled: number; alive: boolean }

export interface RunStats {
  wave: number;
  score: number;
  kills: number;
  shots: number;
  hits: number;
  durationMs: number;
  /** Boss yang tumbang di run ini. */
  bosses: number;
  /** Peti suplai yang didapat (power-up Peti Suplai). */
  crates: number;
  practice: boolean;
}

export interface GameEvents {
  onDead: (s: RunStats) => void;
}

export interface GameDeps {
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement;
  hud: Hud;
  flash: MuzzleFlash;
  sfx: Sfx;
  palette: Palette;
  /** quaternion kamera per frame (sudah dihaluskan dan dikalibrasi) */
  orientation: (dt: number) => Quaternion;
  /** FOV vertikal dasar (derajat), dihitung dari video & layar */
  baseFov: () => number;
  /** Senjata yang dibawa run ini (gudang senjata). */
  loadout?: () => Loadout;
  events: GameEvents;
  seed?: number;
}

export class Game {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(70, 1, 0.05, 120);
  readonly renderer: WebGLRenderer;
  private fx: Effects;
  private arsenal: Arsenal;
  private enemies: Enemy[] = [];
  private bolts: Bolt[] = [];
  private rockets: Rocket[] = [];
  private r: Rng;
  private nextId = 1;

  private time = 0;
  private acc = 0;
  private lastFrame = 0;
  private paused = true;
  private over = false;
  /** Latihan: tidak bisa kalah, skor tidak dicatat. */
  practice = false;
  /** Sedang memilih power-up setelah boss: waktu game berhenti. */
  private choosing: PowerId[] | null = null;

  private wave: WaveDef | null = null;
  private waveN = 0;
  private waveStart = 0;
  private spawnIdx = 0;
  private intermissionUntil = 0;
  private bossOrder: BossId[] = [];
  private bossMax = 0;
  private lastOvercharge = 0;

  private maxHp = PLAYER.maxHp;
  private hp = PLAYER.maxHp;
  private shield = PLAYER.maxShield;
  private lastHurt = -1e9;
  private wasRegen = false;
  private stats: RunStats = blankStats(false);

  private powers: Partial<Record<PowerId, number>> = {};
  private hitCount = 0;
  private helper: { model: DroneModel; nextShot: number } | null = null;

  private pendingGear: { id: GearId; at: Vector3; fireAt: number }[] = [];
  private smokeUntil = 0;

  private trigger = false;
  private triggerFresh = false;
  private aim = false;
  private zoom = 1;

  // objek sementara (tanpa alokasi per frame)
  private ray = new Ray();
  private v1 = new Vector3();
  private v2 = new Vector3();
  private v3 = new Vector3();
  private fwd = new Vector3();

  constructor(private d: GameDeps) {
    this.r = rng(d.seed ?? (Date.now() & 0xffffffff));
    this.arsenal = new Arsenal(d.loadout?.());
    this.bossOrder = shuffleBosses(this.r);
    this.renderer = new WebGLRenderer({ canvas: d.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    this.scene.add(new HemisphereLight(0xdde8ff, 0x1a1408, 1.4));
    const sun = new DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, 6, 3);
    this.scene.add(sun);
    this.scene.add(this.camera);
    this.fx = new Effects(this.scene, d.palette);
    this.resize();
    addEventListener('resize', this.resize);
  }

  // ------------------------------------------------------------------ kontrol dari luar
  start() {
    this.over = false;
    this.paused = false;
    this.lastFrame = performance.now();
    if (this.practice) this.d.hud.banner.show('Latihan', 'Tidak bisa kalah. Coba senjata dan granat sepuasnya.', 'info', 2600);
    else this.d.hud.banner.show('Bersiap', 'Drone bisa muncul di belakangmu. Terus berputar.', 'info', FIRST_WAVE_DELAY_MS);
    this.intermissionUntil = this.time + FIRST_WAVE_DELAY_MS;
    this.syncWeaponHud();
  }

  /** Bersihkan dunia dan statistik untuk run baru (konteks WebGL tetap dipakai). */
  reset(practice = false) {
    for (const e of this.enemies) this.removeEnemy(e);
    for (const b of this.bolts) this.removeBolt(b);
    for (const r of this.rockets) {
      this.scene.remove(r.obj);
      disposeTree(r.obj);
    }
    if (this.helper) {
      this.scene.remove(this.helper.model.root);
      disposeTree(this.helper.model.root);
      this.helper = null;
    }
    this.enemies = [];
    this.bolts = [];
    this.rockets = [];
    this.pendingGear = [];
    this.practice = practice;
    this.arsenal = new Arsenal(this.d.loadout?.());
    this.bossOrder = shuffleBosses(this.r);
    this.bossMax = 0;
    this.smokeUntil = 0;
    this.choosing = null;
    this.powers = {};
    this.hitCount = 0;
    this.wave = null;
    this.waveN = 0;
    this.spawnIdx = 0;
    this.maxHp = PLAYER.maxHp;
    this.hp = PLAYER.maxHp;
    this.shield = PLAYER.maxShield;
    this.lastHurt = -1e9;
    this.wasRegen = false;
    this.stats = blankStats(practice);
    this.trigger = false;
    this.triggerFresh = false;
    this.aim = false;
    this.over = false;
    this.paused = true;
    this.d.hud.aim.set(false);
    this.d.hud.crosshair.setAim(false);
    this.d.hud.weapons.setSlots(this.arsenal.slots, this.arsenal.gear);
    this.d.hud.crosshair.setWeapon(this.arsenal.def.cls);
    this.d.hud.boss.hide();
    this.d.hud.screenFx.clear();
    this.d.hud.powers.hide();
  }

  get activeWeapon() {
    return this.arsenal.active;
  }

  get loadoutSlots() {
    return this.arsenal.slots;
  }

  get powerLevels() {
    return { ...this.powers };
  }

  get isChoosing() {
    return !!this.choosing;
  }

  pause() {
    this.paused = true;
    this.trigger = false;
    this.d.hud.fire.el.removeAttribute('data-pressed');
  }

  resume() {
    if (this.over) return;
    this.paused = false;
    this.lastFrame = performance.now();
  }

  get isPaused() {
    return this.paused;
  }

  setTrigger(down: boolean) {
    if (down && !this.trigger) this.triggerFresh = true;
    this.trigger = down;
  }

  setAim(on: boolean) {
    this.aim = on;
    this.d.hud.crosshair.setAim(on);
    this.d.sfx.play('aim');
  }

  selectWeapon(w: WeaponId) {
    if (!this.arsenal.select(w)) return;
    this.d.hud.crosshair.setWeapon(this.arsenal.def.cls);
    this.d.hud.crosshair.setAim(this.aim);
    this.d.sfx.play('switch');
    impact('light');
    this.syncWeaponHud();
  }

  cycleWeapon() {
    this.selectWeapon(this.arsenal.next());
  }

  /** Slot ke-n (1, 2) dari tombol angka. */
  selectSlot(n: number) {
    const w = this.arsenal.slots[n - 1];
    if (w) this.selectWeapon(w);
  }

  reload() {
    if (this.arsenal.reload(this.time)) this.d.sfx.play('reload');
  }

  dispose() {
    removeEventListener('resize', this.resize);
    for (const e of this.enemies) this.removeEnemy(e);
    this.renderer.dispose();
  }

  resize = () => {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  // ------------------------------------------------------------------ loop
  /** Dipanggil tiap requestAnimationFrame oleh app. */
  frame(now: number) {
    const dtReal = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    // arah pandang tetap diperbarui saat dijeda supaya tidak "meloncat" ketika dilanjutkan
    const q = this.d.orientation(dtReal || FIXED);
    this.camera.quaternion.copy(q);
    if (!this.paused && !this.over && !this.choosing) {
      this.acc += dtReal;
      let steps = 0;
      while (this.acc >= FIXED && steps < 6) {
        this.step(FIXED);
        this.acc -= FIXED;
        steps++;
      }
    }
    // zoom AIM: kamera 3D dan video dizoom bersama agar dunia tetap menempel pada ruangan
    const targetZoom = this.aim ? this.arsenal.def.aimZoom : 1;
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dtReal * 14);
    const fov = this.d.baseFov() / this.zoom;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.d.video.style.transform = this.zoom > 1.001 ? `scale(${this.zoom.toFixed(3)})` : '';
    this.camera.updateMatrixWorld();
    this.syncHud();
    this.renderer.render(this.scene, this.camera);
  }

  private step(dt: number) {
    this.time += dt * 1000;
    this.stats.durationMs += dt * 1000;
    const now = this.time;

    // reload selesai
    if (this.arsenal.tick(now)) this.syncWeaponHud();

    // menembak (burst tetap keluar walau tombol sudah dilepas)
    if (this.trigger || this.triggerFresh || this.arsenal.burstPending) {
      const res = this.arsenal.tryFire(now, this.triggerFresh);
      if (res === 'shot') this.fire();
      else if (res === 'empty' && this.triggerFresh) {
        this.d.sfx.play('empty');
        this.reload();
      }
      this.triggerFresh = false;
    }

    this.updateWaves(now);
    this.updateGear(now);
    for (const e of this.enemies) this.updateEnemy(e, dt, now);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.updateBolts(dt);
    this.updateRockets(dt);
    this.updateHelper(dt, now);
    this.fx.update(dt);

    // perisai pulih
    const regen = now - this.lastHurt > PLAYER.shieldRegenDelayMs && this.shield < PLAYER.maxShield;
    if (regen) this.shield = Math.min(PLAYER.maxShield, this.shield + PLAYER.shieldRegenPerSec * dt);
    if (this.wasRegen && this.shield >= PLAYER.maxShield) this.d.sfx.play('shieldUp');
    this.wasRegen = regen;
  }

  // ------------------------------------------------------------------ gelombang
  private updateWaves(now: number) {
    if (!this.wave) {
      if (now >= this.intermissionUntil) this.beginWave(this.waveN + 1);
      return;
    }
    const w = this.wave;
    const alive = this.enemies.length;
    while (this.spawnIdx < w.spawns.length && now - this.waveStart >= w.spawns[this.spawnIdx].atMs && alive < w.maxAlive) {
      const s = w.spawns[this.spawnIdx++];
      this.spawn(s.kind, this.v1.setFromSphericalCoords(s.dist, Math.PI / 2 - s.pitch, Math.PI + s.yaw), w.bossLevel, s.boss);
      break; // satu per langkah: tidak pernah menumpuk di satu frame
    }
    if (this.spawnIdx >= w.spawns.length && this.enemies.length === 0) this.clearWave();
  }

  private beginWave(n: number) {
    const prevOc = this.lastOvercharge;
    this.waveN = n;
    this.stats.wave = n;
    this.wave = makeWave(n, this.r, this.bossOrder);
    this.waveStart = this.time;
    this.spawnIdx = 0;
    this.bossMax = 0;
    if (this.wave.boss) {
      const b = BOSSES[this.wave.bossId ?? 'penjaga'];
      this.d.hud.banner.show(`Boss: ${b.label}`, `Gelombang ${n} · ${b.hint}`, 'boss', 3000);
      this.d.sfx.play('shieldBreak');
      impact('heavy');
    } else if (this.wave.overcharge > 0 && this.wave.overcharge !== prevOc) {
      this.d.hud.banner.show('Overcharge', `Gelombang ${n} · drone lebih tebal dan cepat`, 'boss', 2200);
    } else {
      this.d.hud.banner.show(`Gelombang ${n}`, n === 1 ? 'Tembak sebelum mereka terlalu dekat' : '', 'info', 1800);
    }
  }

  private clearWave() {
    const n = this.waveN;
    const bonus = 100 * n;
    this.stats.score += bonus;
    const wasBoss = !!this.wave?.boss;
    const heal = wasBoss ? 40 : 10;
    this.hp = Math.min(this.maxHp, this.hp + heal);
    if (wasBoss) this.shield = PLAYER.maxShield;
    this.intermissionUntil = this.time + INTERMISSION_MS;
    this.d.hud.boss.hide();
    this.d.sfx.play('shieldUp');
    if (wasBoss) {
      this.d.hud.banner.show('Boss tumbang', `Gelombang ${n} bersih · +${bonus} skor · +${heal} darah · perisai penuh`, 'clear', INTERMISSION_MS - 400);
      this.offerPowerUp();
    } else {
      this.d.hud.banner.show(`Gelombang ${n} bersih`, `+${bonus} skor · +${heal} darah`, 'clear', INTERMISSION_MS - 400);
    }
    this.lastOvercharge = this.wave?.overcharge ?? 0;
    this.wave = null;
  }

  // ------------------------------------------------------------------ power-up
  private offerPowerUp() {
    const offer = offerPowers(this.powers, this.r);
    if (!offer.length) return;
    this.choosing = offer;
    this.trigger = false;
    this.d.hud.fire.el.removeAttribute('data-pressed');
    this.d.sfx.play('powerup');
    this.d.hud.powers.offer(
      offer.map((id) => ({ id, label: POWERS[id].label, level: (this.powers[id] ?? 0) + 1, text: POWERS[id].levels[this.powers[id] ?? 0] })),
      (id) => this.pickPower(id as PowerId),
    );
  }

  /** Pilihan power-up yang sedang ditawarkan (untuk tombol 1-3 dan tes). */
  get offeredPowers() {
    return this.choosing ? [...this.choosing] : [];
  }

  /** Pilih power-up yang ditawarkan (dari kartu, tombol 1-3, atau tes). */
  pickPower(id: PowerId) {
    if (!this.choosing?.includes(id)) return;
    this.choosing = null;
    this.d.hud.powers.hide();
    const lvl = (this.powers[id] = (this.powers[id] ?? 0) + 1);
    this.d.sfx.play('ui');
    this.lastFrame = performance.now();
    if (id === 'tambal') {
      this.maxHp += 25;
      this.hp = this.maxHp;
    } else if (id === 'peti') {
      this.stats.crates += lvl === 3 ? 2 : 1;
      this.arsenal.gearLeft = Math.max(this.arsenal.gearLeft, GEAR[this.arsenal.gear].perGame);
      this.syncWeaponHud();
    } else if (id === 'sahabat' && !this.helper) {
      const model = buildDrone('light', this.d.palette, undefined, this.d.palette.accent);
      model.root.scale.setScalar(0.6);
      this.scene.add(model.root);
      this.helper = { model, nextShot: this.time + 800 };
    }
    this.d.hud.banner.show(`${POWERS[id].label} ${roman(lvl)}`, POWERS[id].levels[lvl - 1], 'clear', 1800);
  }

  // ------------------------------------------------------------------ musuh
  private spawn(kind: EnemyKind, at: Vector3, bossLevel = 1, bossId?: BossId, mini = false) {
    const def = ENEMIES[kind];
    const boss = kind === 'boss' ? BOSSES[bossId ?? 'penjaga'] : undefined;
    const model = buildDrone(kind, this.d.palette, boss?.id);
    model.root.position.copy(at);
    model.root.scale.setScalar(0.001);
    this.scene.add(model.root);
    const oc = overchargeMult(this.wave?.overcharge ?? 0);
    let maxHp = boss ? Math.round(bossHp(def.hp, bossLevel) * boss.hpMult) : Math.round(def.hp * oc.hp);
    let scale = boss ? boss.scale : 1;
    if (mini) {
      maxHp = Math.round(maxHp * 0.3);
      scale *= 0.5;
    }
    const e: Enemy = {
      id: this.nextId++, def, boss, mini, model, pos: model.root.position, hp: maxHp, maxHp,
      speedMult: boss ? 1 : oc.speed, scale, age: 0,
      fireAt: this.time + 1000 * (1.5 + this.r() * 1.5), telegraphUntil: 0,
      orbitDir: this.r() < 0.5 ? -1 : 1, phase: this.r() * Math.PI * 2, hitFlash: 0,
      nextSummon: this.time + 9000, stunUntil: 0, mode: 'move', modeUntil: this.time + 4000 + this.r() * 2000,
      dashDir: new Vector3(), burstLeft: 0, nextBurst: 0, dead: false,
    };
    this.enemies.push(e);
    if (boss) {
      this.bossMax += maxHp;
      this.d.hud.boss.show(boss.label);
      this.syncBossBar();
    }
  }

  private syncBossBar() {
    const bosses = this.enemies.filter((e) => e.boss && !e.dead);
    if (!bosses.length) return;
    this.d.hud.boss.set(bosses.reduce((s, e) => s + Math.max(0, e.hp), 0), Math.max(1, this.bossMax));
  }

  private updateEnemy(e: Enemy, dt: number, now: number) {
    e.age += dt;
    const m = e.model;
    const s = Math.min(1, e.age / SPAWN_ANIM);
    m.root.scale.setScalar((s < 1 ? 1 - Math.pow(1 - s, 3) : 1) * e.scale);
    for (const sp of m.spinners) sp.rotation.z += dt * (e.def.kind === 'light' ? 22 : e.def.kind === 'charger' ? 14 : 2.5);
    m.root.lookAt(0, 0, 0);

    // kedip saat terkena / ancang-ancang menembak
    e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
    const tele = e.telegraphUntil > now || e.mode === 'tele';
    const stunned = e.stunUntil > now;
    m.neon.emissiveIntensity = stunned ? 0.3 + Math.abs(Math.sin(now / 60)) : 1.6 + e.hitFlash * 4 + (tele ? 2 + Math.sin(now / 40) * 1.5 : 0);
    m.hull.emissive.setScalar(e.hitFlash * 0.6);
    m.eye.scale.setScalar(tele ? 1.5 : 1);
    m.root.visible = e.mode !== 'cloak';
    if (s < 1) return; // masih muncul: belum bergerak / menyerang
    if (stunned) {
      e.pos.y += Math.sin(now / 45) * 0.4 * dt;
      e.telegraphUntil = 0;
      return;
    }

    const dist = e.pos.length();
    const toPlayer = this.v2.copy(e.pos).multiplyScalar(-1 / Math.max(dist, 1e-3));
    const def = e.def;
    const t = e.age;
    const speed = def.speed * e.speedMult;

    if (def.kind === 'light') {
      // menukik dengan gerak zig-zag, makin cepat saat dekat
      const side = this.v3.crossVectors(toPlayer, Y_UP).normalize();
      e.pos.addScaledVector(toPlayer, speed * (dist < 5 ? 1.7 : 1) * dt);
      e.pos.addScaledVector(side, Math.sin(t * 3.2 + e.phase) * 1.4 * dt);
      e.pos.y += Math.cos(t * 2.1 + e.phase) * 0.5 * dt;
      if (dist < 1.1) {
        this.hurt(def.contactDamage);
        this.killEnemy(e, false, false);
      }
      return;
    }

    if (def.kind === 'charger' || e.boss?.id === 'seruduk') {
      this.updateCharger(e, dt, now, dist, toPlayer);
      return;
    }

    if (e.boss?.id === 'bayangan') {
      // terlihat beberapa detik, lalu menghilang dan pindah ke arah lain
      if (now >= e.modeUntil) {
        if (e.mode === 'cloak') {
          const a = this.r() * Math.PI * 2;
          e.pos.set(Math.cos(a) * dist, e.pos.y, Math.sin(a) * dist);
          e.mode = 'move';
          e.modeUntil = now + 4200;
          e.fireAt = Math.min(e.fireAt, now + 1200);
          this.fx.sparks(e.pos, e.model.neon.color, true);
        } else {
          e.mode = 'cloak';
          e.modeUntil = now + 2400;
          e.telegraphUntil = 0;
        }
      }
      if (e.mode === 'cloak') return;
    }

    // penembak, lapis baja, penyergap, boss: mendekat ke jarak favorit, lalu mengitari pemain
    if (dist > def.preferredDist + 0.4) {
      e.pos.addScaledVector(toPlayer, speed * dt);
    } else {
      const orbit = (def.kind === 'boss' ? 0.12 : def.kind === 'armored' ? 0.1 : def.kind === 'ambusher' ? 0.6 : 0.28) * e.orbitDir;
      const a = orbit * dt;
      const x = e.pos.x, z = e.pos.z;
      e.pos.x = x * Math.cos(a) - z * Math.sin(a);
      e.pos.z = x * Math.sin(a) + z * Math.cos(a);
    }
    e.pos.y += Math.sin(t * 1.3 + e.phase) * 0.25 * dt;
    e.pos.y = MathUtils.clamp(e.pos.y, -1.2, dist * 0.8);

    // penyergap: tembakan beruntun 3 peluru
    if (e.burstLeft > 0 && now >= e.nextBurst) {
      e.burstLeft--;
      e.nextBurst = now + 160;
      this.shootBolt(e, 0);
    }

    // ancang-ancang 600 ms lalu menembak
    const enraged = !!e.boss && e.hp < e.maxHp * 0.5;
    if (!tele && e.telegraphUntil === 0 && now >= e.fireAt) e.telegraphUntil = now + 600;
    if (e.telegraphUntil !== 0 && now >= e.telegraphUntil) {
      e.telegraphUntil = 0;
      const [a, b] = def.fireEverySec;
      e.fireAt = now + 1000 * (a + this.r() * (b - a)) * (enraged ? 0.7 : 1);
      this.attack(e);
    }
    // Penjaga dan Pemecah memanggil drone ringan
    if ((e.boss?.id === 'penjaga' || (e.boss?.id === 'pemecah' && !e.mini)) && now >= e.nextSummon && this.enemies.length < 8) {
      e.nextSummon = now + (enraged ? 6500 : 9000);
      const side = this.v1.copy(e.pos).negate().normalize().cross(Y_UP).normalize();
      for (const k of [-1, 1]) this.spawn('light', this.v3.copy(e.pos).addScaledVector(side, k * 1.8));
    }
  }

  /** Pola serangan per jenis. */
  private attack(e: Enemy) {
    const id = e.boss?.id;
    if (e.def.kind === 'ambusher') {
      e.burstLeft = 3;
      e.nextBurst = this.time;
      return;
    }
    if (!id) {
      this.shootBolt(e, 0);
      return;
    }
    const lvl = Math.min(4, Math.floor(this.waveN / 5));
    if (id === 'hujan') {
      // kipas lebar: hanya yang tengah mengarah ke pemain
      const shots = 9 + lvl;
      for (let i = 0; i < shots; i++) this.shootBolt(e, (i - (shots - 1) / 2) * 0.55, 0.75);
    } else if (id === 'pelontar') {
      for (const k of [-0.6, 0.6]) this.shootBolt(e, k, 0.4, 2.4, 24);
    } else if (id === 'kembar' || e.mini) {
      for (const k of [-0.3, 0, 0.3]) this.shootBolt(e, k);
    } else {
      const shots = 3 + lvl;
      for (let i = 0; i < shots; i++) this.shootBolt(e, (i - (shots - 1) / 2) * 0.45, 0.85);
    }
  }

  /** Penyeruduk (drone dan boss): melayang, ancang-ancang, lalu menerjang lurus ke pemain. */
  private updateCharger(e: Enemy, dt: number, now: number, dist: number, toPlayer: Vector3) {
    const boss = !!e.boss;
    const hover = boss ? 12 : e.def.preferredDist;
    if (e.mode === 'move') {
      if (dist > hover + 0.4) e.pos.addScaledVector(toPlayer, (boss ? 1.2 : 2.2) * e.speedMult * dt);
      else {
        const a = 0.25 * e.orbitDir * dt;
        const x = e.pos.x, z = e.pos.z;
        e.pos.x = x * Math.cos(a) - z * Math.sin(a);
        e.pos.z = x * Math.sin(a) + z * Math.cos(a);
      }
      if (now >= e.fireAt && dist <= hover + 2) {
        e.mode = 'tele';
        e.modeUntil = now + (boss ? 900 : 700);
      }
    } else if (e.mode === 'tele') {
      if (now >= e.modeUntil) {
        e.mode = 'dash';
        e.dashDir.set(0, -0.15, 0).sub(e.pos).normalize();
      }
    } else if (e.mode === 'dash') {
      e.pos.addScaledVector(e.dashDir, (boss ? 6 : e.def.speed) * e.speedMult * dt);
      if (e.pos.length() < (boss ? 2 : 1.1)) {
        this.hurt(boss ? 32 : e.def.contactDamage);
        if (!boss) {
          this.killEnemy(e, false, false);
          return;
        }
        e.mode = 'back';
      } else if (e.pos.dot(e.dashDir) > 0) {
        // terlewat (pemain tidak tertabrak): kembali melayang
        e.mode = 'back';
      }
    } else if (e.mode === 'back') {
      e.pos.addScaledVector(toPlayer, -3 * dt);
      if (e.pos.length() > hover) {
        e.mode = 'move';
        const [a, b] = e.def.fireEverySec;
        e.fireAt = now + 1000 * (a + this.r() * (b - a)) * (boss ? 1.4 : 1);
      }
    }
  }

  /** Peluru musuh. spreadM: geser ke samping (m) dari dada pemain; size/dmg untuk bom Pelontar. */
  private shootBolt(e: Enemy, spreadM: number, speedMult = 1, size = 1, dmg = e.def.boltDamage) {
    const obj = boltMesh(this.d.palette);
    const start = this.v1.copy(e.model.eye.getWorldPosition(this.v3));
    obj.position.copy(start);
    const scale = size * (e.def.kind === 'armored' ? 1.5 : 1);
    obj.scale.setScalar(scale);
    this.scene.add(obj);
    // bidik sedikit di bawah kamera (dada pemain) + sebaran samping; asap membuat bidikan meleset
    const target = this.v2.set(0, -0.15, 0);
    let side = spreadM;
    if (this.smokeUntil > this.time && this.r() < 0.75) side += (this.r() < 0.5 ? -1 : 1) * (1.2 + this.r());
    if (side) target.addScaledVector(this.v3.crossVectors(this.v1.clone().normalize(), Y_UP).normalize(), side);
    const vel = target.sub(start).normalize().multiplyScalar(BOLT.speed * speedMult);
    this.bolts.push({ obj, pos: obj.position, vel: vel.clone(), dmg, radius: BOLT.radius * scale, alive: true });
    this.d.sfx.play('smg', this.panOf(start));
  }

  private updateBolts(dt: number) {
    for (const b of this.bolts) {
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.length() < BOLT.hitDist + (b.radius - BOLT.radius)) {
        this.hurt(b.dmg);
        this.removeBolt(b);
      } else if (b.pos.length() > 40) {
        this.removeBolt(b);
      }
    }
    this.bolts = this.bolts.filter((b) => b.alive);
  }

  private removeBolt(b: Bolt) {
    b.alive = false;
    this.scene.remove(b.obj);
    disposeTree(b.obj);
  }

  // ------------------------------------------------------------------ menembak
  private fire() {
    const def = this.arsenal.def;
    const cls = def.cls;
    this.stats.shots++;
    this.d.sfx.shot(cls);
    this.d.hud.crosshair.kick(def.recoil);
    impact(def.recoil >= 10 ? 'heavy' : def.recoil >= 5 ? 'medium' : 'light');
    this.syncWeaponHud();

    if (def.fireMode === 'projectile') {
      this.camera.getWorldDirection(this.fwd);
      const obj = rocketMesh(this.d.palette);
      const start = new Vector3(0, -0.18, 0).applyQuaternion(this.camera.quaternion);
      obj.position.copy(start);
      obj.lookAt(this.v1.copy(start).sub(this.fwd)); // ekor (+z) menghadap belakang
      this.scene.add(obj);
      this.rockets.push({ obj, pos: obj.position, dir: this.fwd.clone(), traveled: 0, alive: true });
      this.d.flash.fire(cls);
      if (this.arsenal.cur.mag === 0) setTimeout(() => this.reload(), 200);
      return;
    }

    // arah tembak = arah kamera + sebaran acak dalam kerucut; shotgun: beberapa butir sekaligus
    const spread = (this.aim ? def.aimSpreadDeg : def.spreadDeg) * DEG;
    const pellets = def.pellets ?? 1;
    const pierce = this.powers.tembus ?? 0;
    let screenTarget: { x: number; y: number } | undefined;
    let anyHit = false;
    for (let k = 0; k < pellets; k++) {
      this.camera.getWorldDirection(this.fwd);
      if (spread > 0) jitterDir(this.fwd, spread, this.v1, this.v2);
      const skip = new Set<Enemy>();
      for (let n = 0; n <= pierce; n++) {
        const hit = this.raycast(this.fwd, skip);
        if (!hit) break;
        screenTarget ??= this.toScreen(hit.point);
        anyHit = true;
        if (hit.bolt) {
          this.fx.sparks(hit.point, this.d.palette.bolt);
          this.removeBolt(hit.bolt);
          this.stats.score += 10;
          this.d.hud.crosshair.hit(false);
          this.d.sfx.play('hit');
          break;
        }
        const e = hit.enemy!;
        skip.add(e);
        this.damageEnemy(e, def.damage, hit.weak, hit.point);
        this.shock(e);
      }
    }
    if (anyHit) this.stats.hits++;
    this.d.flash.fire(cls, screenTarget);
    if (this.arsenal.cur.mag === 0) setTimeout(() => this.reload(), 200);
  }

  /** Power-up Kejut: tiap kena ke-N membuat drone lumpuh sebentar. */
  private shock(e: Enemy) {
    const lvl = this.powers.kejut ?? 0;
    if (!lvl || e.dead) return;
    this.hitCount++;
    if (this.hitCount % [0, 6, 4, 3][lvl] === 0) {
      e.stunUntil = this.time + (e.boss ? 700 : 1500);
      this.fx.sparks(e.pos, this.d.palette.accent, true);
    }
  }

  /** Raycast dari kamera: titik lemah (mata) diperiksa lebih dulu dan sedikit diperbesar agar adil di HP. */
  private raycast(dir: Vector3, skip?: Set<Enemy>): { enemy?: Enemy; bolt?: Bolt; weak: boolean; point: Vector3; t: number } | null {
    this.ray.set(this.camera.position, dir);
    let best: { enemy?: Enemy; bolt?: Bolt; weak: boolean; point: Vector3; t: number } | null = null;
    for (const e of this.enemies) {
      if (e.dead || e.age < SPAWN_ANIM * 0.5 || e.mode === 'cloak' || skip?.has(e)) continue;
      const eye = e.model.eye.getWorldPosition(this.v3);
      const te = raySphere(this.ray, eye, e.def.eyeRadius * e.scale * 1.35);
      if (te !== null && te < MAX_RANGE && (!best || te < best.t)) {
        best = { enemy: e, weak: true, t: te, point: this.ray.at(te, new Vector3()) };
        continue;
      }
      const tb = raySphere(this.ray, e.pos, e.def.radius * e.scale);
      if (tb !== null && tb < MAX_RANGE && (!best || tb < best.t)) best = { enemy: e, weak: false, t: tb, point: this.ray.at(tb, new Vector3()) };
    }
    for (const b of this.bolts) {
      const tb = raySphere(this.ray, b.pos, b.radius * 1.8);
      if (tb !== null && (!best || tb < best.t)) best = { bolt: b, weak: false, t: tb, point: this.ray.at(tb, new Vector3()) };
    }
    return best;
  }

  private damageEnemy(e: Enemy, dmg: number, weak: boolean, at: Vector3, shrapnel = false) {
    if (e.dead || e.mode === 'cloak') return;
    let mult = weak ? e.def.eyeMult * [1, 1.5, 2, 2.5][this.powers.mata ?? 0] : e.def.bodyMult;
    if (weak && e.mode === 'dash' && e.boss) mult *= 1.5; // Penyeruduk Raksasa rawan saat menerjang
    e.hp -= dmg * mult;
    e.hitFlash = 1;
    if (e.boss) this.syncBossBar();
    if (e.hp <= 0) {
      this.killEnemy(e, true, weak, shrapnel);
    } else {
      this.fx.sparks(at, e.model.neon.color, weak);
      this.d.hud.crosshair.hit(false);
      this.d.sfx.play('hit', this.panOf(e.pos));
    }
  }

  private killEnemy(e: Enemy, byPlayer: boolean, weak: boolean, shrapnel = false) {
    if (e.dead) return;
    e.dead = true;
    this.fx.explode(e.pos, e.def.radius * e.scale, e.model.neon.color);
    this.d.sfx.play('explosion', this.panOf(e.pos));
    if (byPlayer) {
      this.stats.kills++;
      this.stats.score += Math.round((e.mini ? e.def.score * 0.25 : e.def.score) * (weak ? 1.5 : 1));
      this.d.hud.crosshair.hit(true);
      this.d.sfx.play('kill');
      impact(e.boss ? 'heavy' : 'medium');
      // Serpih: drone yang hancur meledak kecil (tidak berantai)
      const sl = this.powers.serpih ?? 0;
      if (sl && !shrapnel && !e.boss) {
        const R = [0, 1.5, 2, 2.5][sl], dmg = [0, 40, 60, 80][sl];
        this.fx.blast(e.pos, R);
        for (const o of [...this.enemies]) {
          if (o === e || o.dead) continue;
          const d = Math.max(0, o.pos.distanceTo(e.pos) - o.def.radius * o.scale);
          if (d < R) this.damageEnemy(o, dmg * (1 - d / R), false, o.pos, true);
        }
      }
    }
    if (e.boss) {
      if (e.boss.id === 'pemecah' && !e.mini) {
        // Pemecah terbelah jadi tiga yang lebih kecil
        const base = e.pos.clone();
        for (let i = 0; i < 3; i++) {
          const off = new Vector3(Math.cos(i * 2.1) * 1.6, (i - 1) * 0.8, Math.sin(i * 2.1) * 1.6);
          this.spawn('boss', base.clone().add(off), Math.max(1, Math.floor(this.waveN / 5)), 'pemecah', true);
        }
        this.d.hud.banner.show('Pemecah terbelah', 'Tiga lagi', 'boss', 1600);
      } else if (!this.enemies.some((o) => o.boss && !o.dead)) {
        this.stats.bosses++;
        this.d.hud.boss.hide();
        for (let i = 0; i < 4; i++) {
          const p = e.pos.clone().add(new Vector3((this.r() - 0.5) * 2, (this.r() - 0.5) * 2, (this.r() - 0.5) * 2));
          setTimeout(() => {
            this.fx.explode(p, 0.6, this.d.palette.exHot);
            this.d.sfx.play('explosion', this.panOf(p));
          }, 180 * (i + 1));
        }
        this.d.hud.banner.show('Boss tumbang', `+${e.def.score} skor`, 'clear', 2200);
      } else {
        this.syncBossBar();
      }
    }
    this.removeEnemy(e);
  }

  private removeEnemy(e: Enemy) {
    this.scene.remove(e.model.root);
    disposeTree(e.model.root);
  }

  private updateRockets(dt: number) {
    const w = WEAPONS.rocket;
    for (const r of this.rockets) {
      const stepLen = (w.projectileSpeed ?? 18) * dt;
      r.pos.addScaledVector(r.dir, stepLen);
      r.traveled += stepLen;
      let direct: Enemy | null = null;
      for (const e of this.enemies) {
        if (!e.dead && e.mode !== 'cloak' && e.age >= SPAWN_ANIM * 0.5 && r.pos.distanceTo(e.pos) < e.def.radius * e.scale + 0.15) {
          direct = e;
          break;
        }
      }
      const hitBolt = this.bolts.find((b) => b.pos.distanceTo(r.pos) < b.radius + 0.25);
      if (direct || hitBolt || r.traveled > 45) this.detonate(r, direct);
    }
    this.rockets = this.rockets.filter((r) => r.alive);
  }

  private detonate(r: Rocket, direct: Enemy | null) {
    const w = WEAPONS.rocket;
    r.alive = false;
    this.scene.remove(r.obj);
    disposeTree(r.obj);
    if (this.blastAt(r.pos, w.splashRadius ?? 2.5, w.splashDamage ?? 80, direct, w.damage)) this.stats.hits++;
  }

  /** Ledakan area (roket, granat ledak). Mengembalikan true bila mengenai sesuatu. */
  private blastAt(at: Vector3, R: number, dmg: number, direct: Enemy | null = null, directDmg = 0) {
    this.fx.blast(at, R);
    this.d.sfx.play('explosion', this.panOf(at));
    impact('heavy');
    let any = false;
    if (direct) {
      this.damageEnemy(direct, directDmg, false, at);
      any = true;
    }
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      const d = Math.max(0, e.pos.distanceTo(at) - e.def.radius * e.scale);
      if (d < R) {
        this.damageEnemy(e, dmg * (1 - d / R), false, e.pos);
        any = true;
      }
    }
    for (const b of this.bolts) if (b.alive && b.pos.distanceTo(at) < R) this.removeBolt(b);
    // ledakan terlalu dekat ikut melukai pemain sedikit
    if (at.length() < R * 0.8) this.hurt(15);
    return any;
  }

  // ------------------------------------------------------------------ granat
  /** Lempar granat ke titik bidik; meledak setelah jeda terbang singkat. */
  throwGear() {
    if (this.paused || this.over || this.choosing) return;
    if (!this.arsenal.throwGear(this.time)) {
      this.d.sfx.play('empty');
      return;
    }
    this.d.sfx.play('throw');
    this.syncWeaponHud();
    this.camera.getWorldDirection(this.fwd);
    const hit = this.raycast(this.fwd);
    const at = hit ? hit.point.clone() : this.fwd.clone().multiplyScalar(8);
    this.pendingGear.push({ id: this.arsenal.gear, at, fireAt: this.time + Math.min(900, 250 + at.length() * 45) });
  }

  get gearLeft() {
    return this.arsenal.gearLeft;
  }

  private updateGear(now: number) {
    if (!this.pendingGear.length) return;
    const due = this.pendingGear.filter((p) => now >= p.fireAt);
    this.pendingGear = this.pendingGear.filter((p) => now < p.fireAt);
    for (const p of due) {
      const g = GEAR[p.id];
      if (p.id === 'frag') {
        if (this.blastAt(p.at, g.radius, g.damage)) this.stats.hits++;
      } else if (p.id === 'flash') {
        this.d.sfx.play('flashbang', this.panOf(p.at));
        // kilat juga menyilaukan pelempar, lebih lama bila meledak dekat
        this.d.hud.screenFx.flash(p.at.length() < 4 ? 1400 : 600);
        for (const e of this.enemies) {
          if (e.dead || e.pos.distanceTo(p.at) > g.radius + e.def.radius * e.scale) continue;
          e.stunUntil = now + g.effectMs * (e.boss ? 0.5 : 1);
          e.telegraphUntil = 0;
          if (e.mode === 'tele' || e.mode === 'dash') e.mode = 'back';
        }
      } else {
        this.d.sfx.play('smokePop', this.panOf(p.at));
        this.smokeUntil = now + g.effectMs;
        this.d.hud.screenFx.smoke(g.effectMs);
      }
    }
  }

  // ------------------------------------------------------------------ drone pembantu
  private updateHelper(dt: number, now: number) {
    const h = this.helper;
    if (!h) return;
    // melayang di samping depan pemain, mengikuti arah pandang
    this.camera.getWorldDirection(this.fwd);
    const yaw = Math.atan2(this.fwd.x, this.fwd.z) + 0.7 + Math.sin(now / 900) * 0.15;
    h.model.root.position.set(Math.sin(yaw) * 1.1, 0.35 + Math.sin(now / 500) * 0.06, Math.cos(yaw) * 1.1);
    for (const sp of h.model.spinners) sp.rotation.z += dt * 22;
    if (now < h.nextShot) return;
    const lvl = this.powers.sahabat ?? 1;
    let target: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.dead || e.mode === 'cloak' || e.age < SPAWN_ANIM || e.pos.length() > 25) continue;
      if (!target || e.pos.length() < target.pos.length()) target = e;
    }
    h.nextShot = now + [1200, 1200, 850, 600][lvl];
    if (!target) return;
    h.model.root.lookAt(target.pos);
    this.d.sfx.play('smg', this.panOf(h.model.root.position));
    this.damageEnemy(target, 12, false, target.pos);
  }

  // ------------------------------------------------------------------ pemain
  private hurt(dmg: number) {
    if (this.over) return;
    this.lastHurt = this.time;
    if (this.practice) {
      // latihan: tetap terasa kena, tapi tidak mengurangi apa pun
      this.d.hud.vignette.hit('shield');
      this.d.sfx.play('shieldHit');
      return;
    }
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed;
      dmg -= absorbed;
      this.d.hud.vignette.hit('shield');
      this.d.sfx.play(this.shield <= 0 ? 'shieldBreak' : 'shieldHit');
    }
    if (dmg > 0) {
      this.hp = Math.max(0, this.hp - dmg);
      this.d.hud.vignette.hit('hp');
      this.d.sfx.play('hurt');
    }
    impact('heavy');
    if (this.hp <= 0) this.die();
  }

  private die() {
    this.over = true;
    this.paused = true;
    this.trigger = false;
    this.choosing = null;
    this.d.hud.boss.hide();
    this.d.hud.powers.hide();
    this.d.events.onDead({ ...this.stats });
  }

  /** Akhiri run dari menu jeda (latihan tidak bisa kalah). */
  end() {
    if (this.over) return;
    this.die();
  }

  // ------------------------------------------------------------------ HUD
  private syncWeaponHud() {
    const now = this.time;
    const hud = this.d.hud;
    hud.weapons.setActive(this.arsenal.active);
    for (const k of this.arsenal.slots) {
      const s = this.arsenal.state[k];
      hud.weapons.setAmmo(k, s.mag, k === this.arsenal.active && s.reloadUntil > now ? 'reloading' : s.mag === 0 ? 'empty' : 'ready');
    }
    hud.weapons.setGear(this.arsenal.gearLeft);
  }

  private syncHud() {
    const hud = this.d.hud;
    const now = this.time;
    const def = this.arsenal.def;
    const mag = this.arsenal.cur.mag;
    const reloading = this.arsenal.isReloading(now);
    const p = this.arsenal.reloadProgress(now);

    hud.vitals.set(this.hp, this.maxHp, this.shield, PLAYER.maxShield, this.wasRegen);
    hud.vignette.setCritical(!this.over && hud.vitals.hpState === 'critical');
    hud.score.set(this.stats.score);
    if (this.wave) {
      const left = this.wave.spawns.length - this.spawnIdx + this.enemies.length;
      hud.wave.set(this.waveN, left, this.wave.boss);
    } else {
      hud.wave.set(Math.max(1, this.waveN), 0, false);
    }
    hud.ammo.set(mag, def.magazine, reloading ? 'reloading' : mag === 0 ? 'empty' : mag <= Math.ceil(def.magazine * 0.25) ? 'low' : 'ok');
    hud.fire.setState(reloading ? 'reloading' : mag === 0 ? 'empty' : def.fireMode === 'auto' ? 'auto' : 'semi');
    hud.fire.setReloadProgress(p);
    hud.crosshair.setReload(reloading ? p : null);
    if (reloading) this.syncWeaponHud();

    // sebaran crosshair dalam piksel layar
    const pxPerDeg = innerHeight / this.camera.fov;
    hud.crosshair.setSpread((this.aim ? def.aimSpreadDeg : def.spreadDeg) * pxPerDeg + 2);

    // di atas musuh?
    this.camera.getWorldDirection(this.fwd);
    const t = this.raycast(this.fwd);
    hud.crosshair.setTarget(!!t?.enemy);

    // panah musuh di luar layar
    const targets: (EdgeTarget & { d: number })[] = [];
    const inv = this.camera.matrixWorldInverse;
    const push = (pos: Vector3, attacking: boolean) => {
      const v = this.v1.copy(pos).applyMatrix4(inv);
      const n = this.v2.copy(pos).project(this.camera);
      if (v.z < 0 && Math.abs(n.x) < 0.92 && Math.abs(n.y) < 0.92) return;
      const ang = Math.abs(v.x) + Math.abs(v.y) < 1e-3 ? Math.PI / 2 : Math.atan2(-v.y, v.x);
      targets.push({ angle: ang, attacking, d: pos.length() });
    };
    for (const e of this.enemies) {
      if (e.age < SPAWN_ANIM * 0.5 || e.mode === 'cloak') continue;
      push(e.pos, e.telegraphUntil > now || e.mode === 'tele' || e.mode === 'dash' || (e.def.kind === 'light' && e.pos.length() < 5));
    }
    for (const b of this.bolts) push(b.pos, true);
    targets.sort((a, b) => a.d - b.d);
    hud.arrows.set(targets.slice(0, MAX_ARROWS));
  }

  private toScreen(p: Vector3) {
    const n = this.v1.copy(p).project(this.camera);
    return { x: ((n.x + 1) / 2) * innerWidth, y: ((1 - n.y) / 2) * innerHeight };
  }

  private panOf(p: Vector3) {
    const v = this.v3.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    return MathUtils.clamp(v.x / Math.max(1, Math.abs(v.z) + Math.abs(v.x)), -1, 1) * 0.9;
  }

  // ------------------------------------------------------------------ hanya tes
  /** Tes: langsung ke gelombang n (musuh yang ada dihapus). */
  debugJumpToWave(n: number) {
    for (const e of this.enemies) this.removeEnemy(e);
    this.enemies = [];
    this.wave = null;
    this.waveN = n - 1;
    this.intermissionUntil = this.time;
  }

  /** Tes: hancurkan semua musuh yang sudah muncul seolah ditembak pemain. */
  debugKillAll() {
    for (const e of [...this.enemies]) if (!e.dead && e.age >= SPAWN_ANIM * 0.5) this.killEnemy(e, true, false);
  }

  /** Tes: lewati sisa drone gelombang ini (yang belum muncul tidak akan muncul), lalu hancurkan semua. */
  debugClearWave() {
    if (this.wave) this.spawnIdx = this.wave.spawns.length;
    // Pemecah terbelah jadi tiga saat hancur: ulangi sampai tidak ada yang tersisa
    for (let i = 0; i < 4; i++) for (const e of [...this.enemies]) if (!e.dead) this.killEnemy(e, true, false);
  }

  get debugEnemies() {
    return this.enemies.map((e) => ({ kind: e.def.kind, boss: e.boss?.id ?? null, mini: e.mini, hp: e.hp, mode: e.mode, stunned: e.stunUntil > this.time }));
  }
}

const Y_UP = new Vector3(0, 1, 0);

const blankStats = (practice: boolean): RunStats => ({
  wave: 0, score: 0, kills: 0, shots: 0, hits: 0, durationMs: 0, bosses: 0, crates: 0, practice,
});

export const roman = (n: number) => ['', 'I', 'II', 'III'][n] ?? String(n);

/** Jarak sepanjang sinar ke bola, atau null. */
function raySphere(ray: Ray, c: Vector3, r: number): number | null {
  const ox = ray.origin.x - c.x, oy = ray.origin.y - c.y, oz = ray.origin.z - c.z;
  const b = ox * ray.direction.x + oy * ray.direction.y + oz * ray.direction.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t = -b - s >= 0 ? -b - s : -b + s;
  return t >= 0 ? t : null;
}

/** Ubah arah `dir` secara acak di dalam kerucut bersudut `angle` (rad). */
function jitterDir(dir: Vector3, angle: number, a: Vector3, b: Vector3) {
  a.set(1, 0, 0);
  if (Math.abs(dir.x) > 0.9) a.set(0, 1, 0);
  b.crossVectors(dir, a).normalize();
  a.crossVectors(b, dir).normalize();
  const r = angle * Math.sqrt(Math.random());
  const th = Math.random() * Math.PI * 2;
  dir.addScaledVector(a, Math.tan(r) * Math.cos(th)).addScaledVector(b, Math.tan(r) * Math.sin(th)).normalize();
}

/** Lepas geometri & material (tekstur glow dipakai bersama, jadi tidak dilepas). */
function disposeTree(o: Object3D) {
  o.traverse((c) => {
    const m = c as Mesh;
    m.geometry?.dispose();
    const mat = m.material as MeshStandardMaterial | MeshStandardMaterial[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}
