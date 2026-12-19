// Efek 3D ber-pool: partikel ledakan/percikan (satu Points), kilatan (sprite), gelombang kejut (cincin).
// Tidak ada alokasi per frame. Partikel memudar dengan menggelapkan warnanya (blending aditif:
// hitam = tak terlihat), jadi tidak perlu alpha per titik.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial,
  Points, PointsMaterial, RingGeometry, Sprite, SpriteMaterial, Vector3, type Scene,
} from 'three';
import { glowTexture } from './meshes';
import type { Palette } from './palette';
import { glowBlend } from './blend';

const MAX_PARTICLES = 900;
const GRAVITY = -3.5;

interface Flash { s: Sprite; t: number; life: number; size: number; on: boolean }
interface Ring { m: Mesh; t: number; life: number; size: number; on: boolean }

export class Effects {
  private pos = new Float32Array(MAX_PARTICLES * 3);
  private col = new Float32Array(MAX_PARTICLES * 3);
  private vel = new Float32Array(MAX_PARTICLES * 3);
  private base = new Float32Array(MAX_PARTICLES * 3);
  private age = new Float32Array(MAX_PARTICLES);
  private life = new Float32Array(MAX_PARTICLES);
  private drag = new Float32Array(MAX_PARTICLES);
  private next = 0;
  private geo = new BufferGeometry();
  private points: Points;
  private flashes: Flash[] = [];
  private rings: Ring[] = [];

  constructor(scene: Scene, private p: Palette) {
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3));
    this.points = new Points(
      this.geo,
      glowBlend(new PointsMaterial({ size: 0.12, map: glowTexture(), vertexColors: true, sizeAttenuation: true })),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < 10; i++) {
      const s = new Sprite(glowBlend(new SpriteMaterial({ map: glowTexture() })));
      s.visible = false;
      scene.add(s);
      this.flashes.push({ s, t: 0, life: 0, size: 0, on: false });
    }
    for (let i = 0; i < 6; i++) {
      const m = new Mesh(
        new RingGeometry(0.85, 1, 40),
        glowBlend(new MeshBasicMaterial({ color: p.exHot, side: DoubleSide })),
      );
      m.visible = false;
      scene.add(m);
      this.rings.push({ m, t: 0, life: 0, size: 0, on: false });
    }
  }

  private emit(at: Vector3, n: number, speed: number, colors: Color[], lifeS: [number, number], dragK: number, up = 0) {
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX_PARTICLES;
      // arah acak seragam di bola
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const sp = speed * (0.35 + Math.random() * 0.65);
      this.pos.set([at.x, at.y, at.z], i * 3);
      this.vel.set([r * Math.cos(th) * sp, u * sp + up, r * Math.sin(th) * sp], i * 3);
      const c = colors[(Math.random() * colors.length) | 0];
      this.base.set([c.r, c.g, c.b], i * 3);
      this.age[i] = 0;
      this.life[i] = lifeS[0] + Math.random() * (lifeS[1] - lifeS[0]);
      this.drag[i] = dragK;
    }
  }

  private flash(at: Vector3, size: number, color: Color, life: number) {
    const f = this.flashes.find((x) => !x.on) ?? this.flashes[0];
    f.on = true; f.t = 0; f.life = life; f.size = size;
    f.s.position.copy(at);
    (f.s.material as SpriteMaterial).color.copy(color);
    f.s.visible = true;
  }

  private ring(at: Vector3, size: number, life: number) {
    const r = this.rings.find((x) => !x.on) ?? this.rings[0];
    r.on = true; r.t = 0; r.life = life; r.size = size;
    r.m.position.copy(at);
    r.m.lookAt(0, 0, 0); // menghadap pemain (pemain di titik asal)
    r.m.visible = true;
  }

  /** Ledakan drone. size ~ radius drone (m). */
  explode(at: Vector3, size: number, tint: Color) {
    const p = this.p;
    const n = Math.min(260, Math.round(60 + size * 140));
    this.emit(at, n, 3 + size * 4, [p.exCore, p.exHot, p.exHot, p.exCool, tint], [0.45, 1.1], 2.2, 0.6);
    this.emit(at, Math.round(n * 0.3), 1.2 + size, [tint, p.exCool], [0.8, 1.6], 1.2, 0.3); // bara lambat
    this.flash(at, 2.2 + size * 3.5, p.exCore, 0.28);
    this.ring(at, 1.6 + size * 3, 0.45);
  }

  /** Percikan kecil saat peluru mengenai (bukan membunuh). */
  sparks(at: Vector3, tint: Color, weak = false) {
    this.emit(at, weak ? 18 : 10, weak ? 3.2 : 2.2, [this.p.exCore, tint], [0.15, 0.35], 4);
    if (weak) this.flash(at, 0.7, this.p.eye, 0.12);
  }

  /** Ledakan roket di udara (tanpa drone). */
  blast(at: Vector3, radius: number) {
    this.emit(at, 160, 2 + radius * 2.5, [this.p.exCore, this.p.exHot, this.p.exCool], [0.4, 0.9], 2.4, 0.4);
    this.flash(at, radius * 2.6, this.p.exHot, 0.3);
    this.ring(at, radius * 1.4, 0.4);
  }

  update(dt: number) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      const j = i * 3;
      if (t >= 1) {
        this.life[i] = 0;
        this.col[j] = this.col[j + 1] = this.col[j + 2] = 0;
        continue;
      }
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[j] *= d; this.vel[j + 1] = this.vel[j + 1] * d + GRAVITY * dt * 0.3; this.vel[j + 2] *= d;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const fade = (1 - t) * (1 - t);
      this.col[j] = this.base[j] * fade; this.col[j + 1] = this.base[j + 1] * fade; this.col[j + 2] = this.base[j + 2] * fade;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;

    for (const f of this.flashes) {
      if (!f.on) continue;
      f.t += dt;
      const t = f.t / f.life;
      if (t >= 1) { f.on = false; f.s.visible = false; continue; }
      f.s.scale.setScalar(f.size * (0.4 + 0.6 * Math.min(1, t * 3)));
      (f.s.material as SpriteMaterial).opacity = 1 - t;
    }
    for (const r of this.rings) {
      if (!r.on) continue;
      r.t += dt;
      const t = r.t / r.life;
      if (t >= 1) { r.on = false; r.m.visible = false; continue; }
      r.m.scale.setScalar(0.2 + r.size * t);
      (r.m.material as MeshBasicMaterial).opacity = 0.8 * (1 - t);
    }
  }
}
