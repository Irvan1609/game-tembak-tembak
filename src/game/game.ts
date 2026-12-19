// Satu run mode Solo: dunia 3D di sekitar pemain (pemain di titik 0,0,0, tidak berjalan),
// drone yang muncul bergelombang, senjata, peluru musuh, ledakan, dan sinkronisasi HUD.
//
// Waktu game (`time`, ms) hanya maju saat tidak dijeda; semua timer memakai waktu ini.
import {
  DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, Quaternion, Ray, Scene, Vector3, WebGLRenderer,
  type Mesh, type MeshStandardMaterial, type Object3D,
} from 'three';
import { PLAYER, WEAPONS, type WeaponClass } from '../data/balance';
import { BOLT, ENEMIES, type EnemyDef, type EnemyKind } from './defs';
import { bossHp, makeWave, type WaveDef } from './waves';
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

interface Enemy {
  id: number;
  def: EnemyDef;
  model: DroneModel;
  pos: Vector3;
  hp: number;
  maxHp: number;
  age: number; // detik sejak muncul
  fireAt: number; // ms game
  telegraphUntil: number; // ms game; >0 = sedang ancang-ancang menembak
  orbitDir: number;
  phase: number;
  hitFlash: number;
  nextSummon: number;
  dead: boolean;
}

interface Bolt { obj: Object3D; pos: Vector3; vel: Vector3; dmg: number; alive: boolean }
interface Rocket { obj: Object3D; pos: Vector3; dir: Vector3; traveled: number; alive: boolean }

export interface RunStats {
  wave: number;
  score: number;
  kills: number;
  shots: number;
  hits: number;
  durationMs: number;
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
  events: GameEvents;
  seed?: number;
}

export class Game {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(70, 1, 0.05, 120);
  readonly renderer: WebGLRenderer;
  private fx: Effects;
  private arsenal = new Arsenal();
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

  private wave: WaveDef | null = null;
  private waveN = 0;
  private waveStart = 0;
  private spawnIdx = 0;
  private intermissionUntil = 0;

  private hp = PLAYER.maxHp;
  private shield = PLAYER.maxShield;
  private lastHurt = -1e9;
  private wasRegen = false;
  private stats: RunStats = { wave: 0, score: 0, kills: 0, shots: 0, hits: 0, durationMs: 0 };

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
    this.d.hud.banner.show('Bersiap', 'Drone bisa muncul di belakangmu. Terus berputar.', 'info', FIRST_WAVE_DELAY_MS);
    this.intermissionUntil = this.time + FIRST_WAVE_DELAY_MS;
    this.syncWeaponHud();
  }

  /** Bersihkan dunia dan statistik untuk run baru (konteks WebGL tetap dipakai). */
  reset() {
    for (const e of this.enemies) this.removeEnemy(e);
    for (const b of this.bolts) this.removeBolt(b);
    for (const r of this.rockets) {
      this.scene.remove(r.obj);
      disposeTree(r.obj);
    }
    this.enemies = [];
    this.bolts = [];
    this.rockets = [];
    this.arsenal = new Arsenal();
    this.wave = null;
    this.waveN = 0;
    this.spawnIdx = 0;
    this.hp = PLAYER.maxHp;
    this.shield = PLAYER.maxShield;
    this.lastHurt = -1e9;
    this.wasRegen = false;
    this.stats = { wave: 0, score: 0, kills: 0, shots: 0, hits: 0, durationMs: 0 };
    this.trigger = false;
    this.triggerFresh = false;
    this.aim = false;
    this.over = false;
    this.paused = true;
    this.d.hud.aim.set(false);
    this.d.hud.crosshair.setAim(false);
    this.d.hud.crosshair.setWeapon('pistol');
    this.d.hud.boss.hide();
  }

  get activeWeapon() {
    return this.arsenal.active;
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

  selectWeapon(w: WeaponClass) {
    if (!this.arsenal.select(w)) return;
    this.d.hud.crosshair.setWeapon(w);
    this.d.hud.crosshair.setAim(this.aim);
    this.d.sfx.play('switch');
    impact('light');
    this.syncWeaponHud();
  }

  cycleWeapon() {
    const order: WeaponClass[] = ['pistol', 'smg', 'rocket'];
    this.selectWeapon(order[(order.indexOf(this.arsenal.active) + 1) % order.length]);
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
    if (!this.paused && !this.over) {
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

    // menembak
    if (this.trigger || this.triggerFresh) {
      const res = this.arsenal.tryFire(now, this.triggerFresh);
      if (res === 'shot') this.fire();
      else if (res === 'empty' && this.triggerFresh) {
        this.d.sfx.play('empty');
        this.reload();
      }
      this.triggerFresh = false;
    }

    this.updateWaves(now);
    for (const e of this.enemies) this.updateEnemy(e, dt, now);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.updateBolts(dt);
    this.updateRockets(dt);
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
      this.spawn(s.kind, this.v1.setFromSphericalCoords(s.dist, Math.PI / 2 - s.pitch, Math.PI + s.yaw), w.bossLevel);
      break; // satu per langkah: tidak pernah menumpuk di satu frame
    }
    if (this.spawnIdx >= w.spawns.length && this.enemies.length === 0) this.clearWave();
  }

  private beginWave(n: number) {
    this.waveN = n;
    this.stats.wave = n;
    this.wave = makeWave(n, this.r);
    this.waveStart = this.time;
    this.spawnIdx = 0;
    if (this.wave.boss) {
      this.d.hud.banner.show('Boss mendekat', `Gelombang ${n}`, 'boss', 2600);
      this.d.sfx.play('shieldBreak');
      impact('heavy');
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
    this.hp = Math.min(PLAYER.maxHp, this.hp + heal);
    if (wasBoss) this.shield = PLAYER.maxShield;
    this.wave = null;
    this.intermissionUntil = this.time + INTERMISSION_MS;
    this.d.hud.boss.hide();
    // gelombang boss: judulnya tetap "Boss tumbang" supaya tidak tertimpa banner gelombang bersih
    if (wasBoss) this.d.hud.banner.show('Boss tumbang', `Gelombang ${n} bersih · +${bonus} skor · +${heal} darah · perisai penuh`, 'clear', INTERMISSION_MS - 400);
    else this.d.hud.banner.show(`Gelombang ${n} bersih`, `+${bonus} skor · +${heal} darah`, 'clear', INTERMISSION_MS - 400);
    this.d.sfx.play('shieldUp');
  }

  // ------------------------------------------------------------------ musuh
  private spawn(kind: EnemyKind, at: Vector3, bossLevel = 1) {
    const def = ENEMIES[kind];
    const model = buildDrone(kind, this.d.palette);
    model.root.position.copy(at);
    model.root.scale.setScalar(0.001);
    this.scene.add(model.root);
    const maxHp = kind === 'boss' ? bossHp(def.hp, bossLevel) : def.hp;
    const e: Enemy = {
      id: this.nextId++, def, model, pos: model.root.position, hp: maxHp, maxHp, age: 0,
      fireAt: this.time + 1000 * (1.5 + this.r() * 1.5), telegraphUntil: 0,
      orbitDir: this.r() < 0.5 ? -1 : 1, phase: this.r() * Math.PI * 2, hitFlash: 0,
      nextSummon: this.time + 9000, dead: false,
    };
    this.enemies.push(e);
    if (kind === 'boss') {
      this.d.hud.boss.show(def.label);
      this.d.hud.boss.set(e.hp, e.maxHp);
    }
  }

  private updateEnemy(e: Enemy, dt: number, now: number) {
    e.age += dt;
    const m = e.model;
    const s = Math.min(1, e.age / SPAWN_ANIM);
    m.root.scale.setScalar(s < 1 ? 1 - Math.pow(1 - s, 3) : 1);
    for (const sp of m.spinners) sp.rotation.z += dt * (e.def.kind === 'light' ? 22 : 2.5);
    m.root.lookAt(0, 0, 0);

    // kedip saat terkena / ancang-ancang menembak
    e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
    const tele = e.telegraphUntil > now;
    m.neon.emissiveIntensity = 1.6 + e.hitFlash * 4 + (tele ? 2 + Math.sin(now / 40) * 1.5 : 0);
    m.hull.emissive.setScalar(e.hitFlash * 0.6);
    m.eye.scale.setScalar(tele ? 1.5 : 1);
    if (s < 1) return; // masih muncul: belum bergerak / menyerang

    const dist = e.pos.length();
    const toPlayer = this.v2.copy(e.pos).multiplyScalar(-1 / Math.max(dist, 1e-3));
    const def = e.def;
    const t = e.age;

    if (def.kind === 'light') {
      // menukik dengan gerak zig-zag, makin cepat saat dekat
      const side = this.v3.crossVectors(toPlayer, Y_UP).normalize();
      const sp = def.speed * (dist < 5 ? 1.7 : 1);
      e.pos.addScaledVector(toPlayer, sp * dt);
      e.pos.addScaledVector(side, Math.sin(t * 3.2 + e.phase) * 1.4 * dt);
      e.pos.y += Math.cos(t * 2.1 + e.phase) * 0.5 * dt;
      if (dist < 1.1) {
        this.hurt(def.contactDamage);
        this.killEnemy(e, false, false);
      }
      return;
    }

    // penembak, lapis baja, boss: mendekat ke jarak favorit, lalu mengitari pemain
    if (dist > def.preferredDist + 0.4) {
      e.pos.addScaledVector(toPlayer, def.speed * dt);
    } else {
      const orbit = (def.kind === 'boss' ? 0.12 : def.kind === 'armored' ? 0.1 : 0.28) * e.orbitDir;
      const a = orbit * dt;
      const x = e.pos.x, z = e.pos.z;
      e.pos.x = x * Math.cos(a) - z * Math.sin(a);
      e.pos.z = x * Math.sin(a) + z * Math.cos(a);
    }
    e.pos.y += Math.sin(t * 1.3 + e.phase) * 0.25 * dt;
    e.pos.y = MathUtils.clamp(e.pos.y, -1.2, dist * 0.8);

    // ancang-ancang 600 ms lalu menembak
    const enraged = def.kind === 'boss' && e.hp < e.maxHp * 0.5;
    if (!tele && e.telegraphUntil === 0 && now >= e.fireAt) e.telegraphUntil = now + 600;
    if (e.telegraphUntil !== 0 && now >= e.telegraphUntil) {
      e.telegraphUntil = 0;
      const [a, b] = def.fireEverySec;
      e.fireAt = now + 1000 * (a + this.r() * (b - a)) * (enraged ? 0.7 : 1);
      if (def.kind === 'boss') {
        const shots = 3 + Math.min(4, this.waveN / 5);
        for (let i = 0; i < shots; i++) this.shootBolt(e, (i - (shots - 1) / 2) * 0.45);
      } else {
        this.shootBolt(e, 0);
      }
    }
    // boss memanggil drone ringan
    if (def.kind === 'boss' && now >= e.nextSummon && this.enemies.length < 8) {
      e.nextSummon = now + (enraged ? 6500 : 9000);
      // toPlayer (v2) sudah tertimpa oleh shootBolt: hitung ulang
      const side = this.v1.copy(e.pos).negate().normalize().cross(Y_UP).normalize();
      for (const k of [-1, 1]) this.spawn('light', this.v3.copy(e.pos).addScaledVector(side, k * 1.8));
    }
  }

  private shootBolt(e: Enemy, spreadM: number) {
    const obj = boltMesh(this.d.palette);
    const start = this.v1.copy(e.model.eye.getWorldPosition(this.v3));
    obj.position.copy(start);
    if (e.def.kind === 'armored') obj.scale.setScalar(1.5);
    this.scene.add(obj);
    // bidik sedikit di bawah kamera (dada pemain) + sebaran samping untuk tembakan beruntun boss
    const target = this.v2.set(0, -0.15, 0);
    if (spreadM) target.addScaledVector(this.v3.crossVectors(this.v1.clone().normalize(), Y_UP).normalize(), spreadM);
    const vel = target.sub(start).normalize().multiplyScalar(BOLT.speed * (e.def.kind === 'boss' ? 0.85 : 1));
    this.bolts.push({ obj, pos: obj.position, vel: vel.clone(), dmg: e.def.boltDamage, alive: true });
    this.d.sfx.play('smg', this.panOf(start));
  }

  private updateBolts(dt: number) {
    for (const b of this.bolts) {
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.length() < BOLT.hitDist) {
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
    const w = this.arsenal.active;
    const def = WEAPONS[w];
    this.stats.shots++;
    this.d.sfx.shot(w);
    this.d.hud.crosshair.kick(w === 'rocket' ? 10 : w === 'smg' ? 3 : 6);
    impact(w === 'rocket' ? 'heavy' : w === 'pistol' ? 'medium' : 'light');
    this.syncWeaponHud();

    // arah tembak = arah kamera + sebaran acak dalam kerucut
    this.camera.getWorldDirection(this.fwd);
    const spread = (this.aim ? def.aimSpreadDeg : def.spreadDeg) * DEG;
    if (spread > 0) jitterDir(this.fwd, spread, this.v1, this.v2);

    if (def.fireMode === 'projectile') {
      const obj = rocketMesh(this.d.palette);
      const start = new Vector3(0, -0.18, 0).applyQuaternion(this.camera.quaternion);
      obj.position.copy(start);
      obj.lookAt(this.v1.copy(start).sub(this.fwd)); // ekor (+z) menghadap belakang
      this.scene.add(obj);
      this.rockets.push({ obj, pos: obj.position, dir: this.fwd.clone(), traveled: 0, alive: true });
      this.d.flash.fire(w);
      if (this.arsenal.cur.mag === 0) setTimeout(() => this.reload(), 200);
      return;
    }

    const hit = this.raycast(this.fwd);
    let screenTarget: { x: number; y: number } | undefined;
    if (hit) {
      screenTarget = this.toScreen(hit.point);
      if (hit.bolt) {
        this.stats.hits++;
        this.fx.sparks(hit.point, this.d.palette.bolt);
        this.removeBolt(hit.bolt);
        this.stats.score += 10;
        this.d.hud.crosshair.hit(false);
        this.d.sfx.play('hit');
      } else if (hit.enemy) {
        this.stats.hits++;
        this.damageEnemy(hit.enemy, def.damage, hit.weak, hit.point);
      }
    }
    this.d.flash.fire(w, screenTarget);
    if (this.arsenal.cur.mag === 0) setTimeout(() => this.reload(), 200);
  }

  /** Raycast dari kamera: titik lemah (mata) diperiksa lebih dulu dan sedikit diperbesar agar adil di HP. */
  private raycast(dir: Vector3): { enemy?: Enemy; bolt?: Bolt; weak: boolean; point: Vector3; t: number } | null {
    this.ray.set(this.camera.position, dir);
    let best: { enemy?: Enemy; bolt?: Bolt; weak: boolean; point: Vector3; t: number } | null = null;
    for (const e of this.enemies) {
      if (e.dead || e.age < SPAWN_ANIM * 0.5) continue;
      const eye = e.model.eye.getWorldPosition(this.v3);
      const te = raySphere(this.ray, eye, e.def.eyeRadius * 1.35);
      if (te !== null && te < MAX_RANGE && (!best || te < best.t)) {
        best = { enemy: e, weak: true, t: te, point: this.ray.at(te, new Vector3()) };
        continue;
      }
      const tb = raySphere(this.ray, e.pos, e.def.radius);
      if (tb !== null && tb < MAX_RANGE && (!best || tb < best.t)) best = { enemy: e, weak: false, t: tb, point: this.ray.at(tb, new Vector3()) };
    }
    for (const b of this.bolts) {
      const tb = raySphere(this.ray, b.pos, BOLT.radius * 1.8);
      if (tb !== null && (!best || tb < best.t)) best = { bolt: b, weak: false, t: tb, point: this.ray.at(tb, new Vector3()) };
    }
    return best;
  }

  private damageEnemy(e: Enemy, dmg: number, weak: boolean, at: Vector3) {
    if (e.dead) return;
    const mult = weak ? e.def.eyeMult : e.def.bodyMult;
    e.hp -= dmg * mult;
    e.hitFlash = 1;
    if (e.def.kind === 'boss') this.d.hud.boss.set(e.hp, e.maxHp);
    if (e.hp <= 0) {
      this.killEnemy(e, true, weak);
    } else {
      this.fx.sparks(at, e.model.neon.color, weak);
      this.d.hud.crosshair.hit(false);
      this.d.sfx.play('hit', this.panOf(e.pos));
    }
  }

  private killEnemy(e: Enemy, byPlayer: boolean, weak: boolean) {
    if (e.dead) return;
    e.dead = true;
    this.fx.explode(e.pos, e.def.radius, e.model.neon.color);
    this.d.sfx.play('explosion', this.panOf(e.pos));
    if (byPlayer) {
      this.stats.kills++;
      this.stats.score += Math.round(e.def.score * (weak ? 1.5 : 1));
      this.d.hud.crosshair.hit(true);
      this.d.sfx.play('kill');
      impact(e.def.kind === 'boss' ? 'heavy' : 'medium');
    }
    if (e.def.kind === 'boss') {
      this.d.hud.boss.hide();
      for (let i = 0; i < 4; i++) {
        const p = e.pos.clone().add(new Vector3((this.r() - 0.5) * 2, (this.r() - 0.5) * 2, (this.r() - 0.5) * 2));
        setTimeout(() => {
          this.fx.explode(p, 0.6, this.d.palette.exHot);
          this.d.sfx.play('explosion', this.panOf(p));
        }, 180 * (i + 1));
      }
      this.d.hud.banner.show('Boss tumbang', `+${e.def.score} skor`, 'clear', 2200);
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
        if (!e.dead && e.age >= SPAWN_ANIM * 0.5 && r.pos.distanceTo(e.pos) < e.def.radius + 0.15) {
          direct = e;
          break;
        }
      }
      const hitBolt = this.bolts.find((b) => b.pos.distanceTo(r.pos) < BOLT.radius + 0.25);
      if (direct || hitBolt || r.traveled > 45) this.detonate(r, direct);
    }
    this.rockets = this.rockets.filter((r) => r.alive);
  }

  private detonate(r: Rocket, direct: Enemy | null) {
    const w = WEAPONS.rocket;
    const R = w.splashRadius ?? 2.5;
    r.alive = false;
    this.scene.remove(r.obj);
    disposeTree(r.obj);
    this.fx.blast(r.pos, R);
    this.d.sfx.play('explosion', this.panOf(r.pos));
    impact('heavy');
    let any = false;
    if (direct) {
      this.damageEnemy(direct, w.damage, false, r.pos);
      any = true;
    }
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      const d = Math.max(0, e.pos.distanceTo(r.pos) - e.def.radius);
      if (d < R) {
        this.damageEnemy(e, (w.splashDamage ?? 80) * (1 - d / R), false, e.pos);
        any = true;
      }
    }
    for (const b of this.bolts) if (b.alive && b.pos.distanceTo(r.pos) < R) this.removeBolt(b);
    if (any) this.stats.hits++;
    // ledakan terlalu dekat ikut melukai pemain sedikit
    if (r.pos.length() < R * 0.8) this.hurt(15);
  }

  // ------------------------------------------------------------------ pemain
  private hurt(dmg: number) {
    if (this.over) return;
    this.lastHurt = this.time;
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
    this.d.hud.boss.hide();
    this.d.events.onDead({ ...this.stats });
  }

  // ------------------------------------------------------------------ HUD
  private syncWeaponHud() {
    const now = this.time;
    const hud = this.d.hud;
    hud.weapons.setActive(this.arsenal.active);
    for (const k of ['pistol', 'smg', 'rocket'] as WeaponClass[]) {
      const s = this.arsenal.state[k];
      hud.weapons.setAmmo(k, s.mag, k === this.arsenal.active && s.reloadUntil > now ? 'reloading' : s.mag === 0 ? 'empty' : 'ready');
    }
  }

  private syncHud() {
    const hud = this.d.hud;
    const now = this.time;
    const def = this.arsenal.def;
    const mag = this.arsenal.cur.mag;
    const reloading = this.arsenal.isReloading(now);
    const p = this.arsenal.reloadProgress(now);

    hud.vitals.set(this.hp, PLAYER.maxHp, this.shield, PLAYER.maxShield, this.wasRegen);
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
      if (e.age < SPAWN_ANIM * 0.5) continue;
      push(e.pos, e.telegraphUntil > now || (e.def.kind === 'light' && e.pos.length() < 5));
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
}

const Y_UP = new Vector3(0, 1, 0);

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

