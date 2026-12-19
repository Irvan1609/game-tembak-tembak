// Model drone prosedural (geometri Three bawaan, tanpa file model). Desain sendiri.
// Setiap drone: lambung gelap + garis/panel neon emisif + "mata" (titik lemah) + halo sprite.
import {
  BoxGeometry, CanvasTexture, CylinderGeometry, DodecahedronGeometry, Group,
  IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, SphereGeometry,
  Sprite, SpriteMaterial, TorusGeometry, type Color, type Object3D,
} from 'three';
import type { BossId, EnemyKind } from '../game/defs';
import type { Palette } from './palette';
import { glowBlend } from './blend';

let glowTex: CanvasTexture | null = null;
/** Tekstur radial putih untuk halo/ledakan (dibuat sekali). */
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  glowTex = new CanvasTexture(c);
  return glowTex;
}

export function halo(color: Color, size: number, opacity = 0.55) {
  const s = new Sprite(glowBlend(new SpriteMaterial({ map: glowTexture(), color, opacity })));
  s.scale.setScalar(size);
  return s;
}

export interface DroneModel {
  root: Group;
  /** bagian yang berputar (rotor / cincin) */
  spinners: Object3D[];
  eye: Mesh;
  /** posisi mata relatif terhadap root (untuk raycast titik lemah) */
  eyeOffset: number;
  glow: Sprite;
  /** material neon (untuk efek kedip saat terkena) */
  neon: MeshStandardMaterial;
  hull: MeshStandardMaterial;
}

const hullMat = (p: Palette) => new MeshStandardMaterial({ color: p.hull, metalness: 0.6, roughness: 0.35 });
const neonMat = (c: Color) => new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, metalness: 0.2, roughness: 0.4 });

/** Warna neon tiap boss, dari palet drone (supaya tiap boss mudah dikenali). */
const BOSS_COLOR: Record<BossId, keyof Palette> = {
  penjaga: 'boss', hujan: 'shooter', pelontar: 'armored', kembar: 'light', bayangan: 'ambusher', pemecah: 'charger', seruduk: 'boss',
};

export function buildDrone(kind: EnemyKind, p: Palette, boss?: BossId, tint?: Color): DroneModel {
  const root = new Group();
  const spinners: Object3D[] = [];
  const color = tint ?? (boss ? p[BOSS_COLOR[boss]] : p[kind]);
  const hull = hullMat(p);
  const neon = neonMat(color);
  const eyeMat = new MeshBasicMaterial({ color: p.eye });
  let eyeOffset = 0;
  let eye: Mesh;
  let glowSize = 1;

  if (kind === 'light') {
    // badan oktahedron kecil, 4 lengan, 4 rotor cincin
    const body = new Mesh(new OctahedronGeometry(0.2, 0), hull);
    body.scale.set(1, 0.6, 1);
    root.add(body);
    const band = new Mesh(new TorusGeometry(0.17, 0.025, 6, 20), neon);
    band.rotation.x = Math.PI / 2;
    root.add(band);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const arm = new Mesh(new BoxGeometry(0.26, 0.03, 0.04), hull);
      arm.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2);
      arm.rotation.y = -a;
      root.add(arm);
      const rotor = new Mesh(new TorusGeometry(0.09, 0.012, 4, 16), neon);
      rotor.position.set(Math.cos(a) * 0.33, 0.04, Math.sin(a) * 0.33);
      rotor.rotation.x = Math.PI / 2;
      root.add(rotor);
      spinners.push(rotor);
    }
    eye = new Mesh(new SphereGeometry(0.07, 12, 8), eyeMat);
    eyeOffset = 0.17;
    glowSize = 1.1;
  } else if (kind === 'shooter') {
    // bola ikosahedron, cincin miring berputar, laras
    const body = new Mesh(new IcosahedronGeometry(0.3, 1), hull);
    body.material.flatShading = true;
    root.add(body);
    const ring = new Mesh(new TorusGeometry(0.42, 0.03, 6, 32), neon);
    ring.rotation.x = Math.PI / 2.4;
    root.add(ring);
    spinners.push(ring);
    const barrel = new Mesh(new CylinderGeometry(0.04, 0.05, 0.22, 8), neon);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.14, 0.26);
    root.add(barrel);
    eye = new Mesh(new SphereGeometry(0.09, 14, 10), eyeMat);
    eyeOffset = 0.27;
    glowSize = 1.5;
  } else if (kind === 'armored') {
    // kotak berat dengan pelat depan dan dua pod samping
    const body = new Mesh(new BoxGeometry(0.62, 0.42, 0.55), hull);
    root.add(body);
    const plate = new Mesh(new BoxGeometry(0.7, 0.5, 0.06), hull);
    plate.position.z = 0.3;
    root.add(plate);
    const trim = new Mesh(new BoxGeometry(0.72, 0.05, 0.08), neon);
    trim.position.set(0, 0.24, 0.3);
    root.add(trim);
    const trim2 = trim.clone();
    trim2.position.y = -0.24;
    root.add(trim2);
    for (const s of [-1, 1]) {
      const pod = new Mesh(new CylinderGeometry(0.12, 0.12, 0.3, 10), neon);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(s * 0.45, 0, 0);
      root.add(pod);
      spinners.push(pod);
    }
    eye = new Mesh(new SphereGeometry(0.1, 14, 10), eyeMat);
    eyeOffset = 0.34;
    glowSize = 1.8;
  } else if (kind === 'charger') {
    // panah ramping: kerucut ke depan, dua sirip, ekor menyala
    const body = new Mesh(new CylinderGeometry(0.02, 0.2, 0.62, 6), hull);
    body.rotation.x = Math.PI / 2;
    root.add(body);
    for (const s of [-1, 1]) {
      const fin = new Mesh(new BoxGeometry(0.42, 0.03, 0.18), neon);
      fin.position.set(s * 0.18, 0, -0.14);
      fin.rotation.z = s * 0.25;
      root.add(fin);
    }
    const tail = new Mesh(new TorusGeometry(0.16, 0.025, 6, 18), neon);
    tail.position.z = -0.3;
    root.add(tail);
    spinners.push(tail);
    eye = new Mesh(new SphereGeometry(0.075, 12, 8), eyeMat);
    eyeOffset = 0.3;
    glowSize = 1.2;
  } else if (kind === 'ambusher') {
    // cakram pipih dengan dua laras dan cincin luar
    const body = new Mesh(new CylinderGeometry(0.34, 0.34, 0.12, 16), hull);
    body.rotation.x = Math.PI / 2;
    root.add(body);
    const ring = new Mesh(new TorusGeometry(0.4, 0.028, 6, 32), neon);
    root.add(ring);
    spinners.push(ring);
    for (const s of [-1, 1]) {
      const barrel = new Mesh(new CylinderGeometry(0.03, 0.035, 0.26, 8), neon);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(s * 0.2, -0.08, 0.16);
      root.add(barrel);
    }
    eye = new Mesh(new SphereGeometry(0.085, 12, 8), eyeMat);
    eyeOffset = 0.1;
    glowSize = 1.4;
  } else {
    // boss: dodekahedron besar, tiga cincin orbit, empat menara
    const body = new Mesh(new DodecahedronGeometry(0.95, 0), hull);
    root.add(body);
    for (let i = 0; i < 3; i++) {
      const ring = new Mesh(new TorusGeometry(1.25 + i * 0.12, 0.04, 6, 48), neon);
      ring.rotation.set(Math.PI / 2 + i * 0.5, i * 0.9, 0);
      const holder = new Group();
      holder.add(ring);
      root.add(holder);
      spinners.push(holder);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const t = new Mesh(new CylinderGeometry(0.08, 0.14, 0.5, 8), neon);
      t.position.set(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.35);
      t.rotation.x = Math.PI / 2;
      root.add(t);
    }
    eye = new Mesh(new SphereGeometry(0.26, 20, 14), eyeMat);
    eyeOffset = 0.88;
    glowSize = 4.2;
  }

  eye.position.z = eyeOffset;
  root.add(eye);
  const glow = halo(color, glowSize, 0.5);
  root.add(glow);
  return { root, spinners, eye, eyeOffset, glow, neon, hull };
}

export function boltMesh(p: Palette) {
  const g = new Group();
  g.add(new Mesh(new SphereGeometry(0.07, 10, 8), new MeshBasicMaterial({ color: p.eye })));
  g.add(halo(p.bolt, 0.7, 0.9));
  return g;
}

export function rocketMesh(p: Palette) {
  const g = new Group();
  const body = new Mesh(new CylinderGeometry(0.035, 0.05, 0.3, 8), new MeshStandardMaterial({ color: p.hull, metalness: 0.7, roughness: 0.3 }));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const flame = halo(p.rocket, 0.5, 1);
  flame.position.z = 0.2;
  g.add(flame);
  return g;
}
