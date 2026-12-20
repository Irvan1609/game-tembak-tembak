// Kilatan tembakan + jejak peluru + asap roket di canvas 2D di atas video dan scene 3D.
// Tidak ada model senjata: "laras" dianggap berada di bawah layar, jadi kilatan muncul di
// tepi bawah-tengah dan jejak peluru melesat ke crosshair. Canvas hanya digambar saat ada efek.
import type { WeaponClass } from '../data/balance';

interface FlashStyle {
  radius: number; // px CSS
  spikes: number;
  lifeMs: number;
  tracer: boolean;
  smoke: number; // jumlah kepulan asap
  screenGlow: number; // 0..1 cahaya hangat di seluruh layar
  shake: boolean;
}

const STYLES: Record<WeaponClass, FlashStyle> = {
  pistol: { radius: 46, spikes: 5, lifeMs: 70, tracer: true, smoke: 0, screenGlow: 0.10, shake: true },
  smg: { radius: 32, spikes: 4, lifeMs: 45, tracer: true, smoke: 0, screenGlow: 0.05, shake: false },
  rifle: { radius: 38, spikes: 5, lifeMs: 55, tracer: true, smoke: 0, screenGlow: 0.07, shake: false },
  marksman: { radius: 60, spikes: 6, lifeMs: 90, tracer: true, smoke: 1, screenGlow: 0.14, shake: true },
  shotgun: { radius: 75, spikes: 8, lifeMs: 100, tracer: true, smoke: 3, screenGlow: 0.18, shake: true },
  lmg: { radius: 36, spikes: 5, lifeMs: 50, tracer: true, smoke: 0, screenGlow: 0.06, shake: false },
  rocket: { radius: 90, spikes: 7, lifeMs: 140, tracer: false, smoke: 7, screenGlow: 0.22, shake: true },
};

interface Fx {
  kind: 'flash' | 'tracer' | 'smoke' | 'glow';
  born: number;
  life: number;
  x: number; y: number;
  r: number;
  rot: number;
  spikes: number;
  vx: number; vy: number;
  tx?: number; ty?: number;
}

export interface FlashColors { core: string; mid: string; outer: string; smoke: string }

export class MuzzleFlash {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private fx: Fx[] = [];
  private raf = 0;
  private dpr = 1;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** 1 = normal. Nilai kecil (mis. 0.05) = gerak lambat, untuk meninjau efek di halaman desain. */
  timeScale = 1;
  /** Warna jejak peluru dari kosmetik (hex); null = warna kilatan bawaan. */
  tracer: string | null = null;
  /** Pengaturan "Kurangi kilat terang": kilatan dan cahaya layar diredupkan. */
  soft = false;

  constructor(private colors: FlashColors, private shakeTarget?: HTMLElement) {
    this.canvas.className = 'fx-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /** Baca warna dari custom property CSS (tokens.css). */
  static colorsFromCss(el: Element = document.documentElement): FlashColors {
    const cs = getComputedStyle(el);
    return {
      core: cs.getPropertyValue('--c-flash-core').trim(),
      mid: cs.getPropertyValue('--c-flash-mid').trim(),
      outer: cs.getPropertyValue('--c-flash-outer').trim(),
      smoke: cs.getPropertyValue('--c-smoke').trim(),
    };
  }

  private resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(innerWidth * this.dpr);
    this.canvas.height = Math.round(innerHeight * this.dpr);
  }

  /** Picu satu tembakan. target = titik layar yang dituju (default tengah layar). */
  fire(weapon: WeaponClass, target?: { x: number; y: number }) {
    const s = STYLES[weapon];
    const now = this.clock();
    const w = innerWidth, h = innerHeight;
    const ox = w / 2 + (Math.random() - 0.5) * 8;
    const oy = h - s.radius * 0.35;
    const scale = this.reduced || this.soft ? 0.6 : 1;
    const r = s.radius * (0.85 + Math.random() * 0.3) * scale;
    this.fx.push({ kind: 'flash', born: now, life: s.lifeMs, x: ox, y: oy, r, rot: Math.random() * Math.PI, spikes: s.spikes, vx: 0, vy: 0 });
    if (s.screenGlow > 0 && !this.soft) this.fx.push({ kind: 'glow', born: now, life: s.lifeMs * 1.6, x: ox, y: oy, r: s.screenGlow * scale, rot: 0, spikes: 0, vx: 0, vy: 0 });
    if (s.tracer) {
      const t = target ?? { x: w / 2, y: h / 2 };
      this.fx.push({ kind: 'tracer', born: now, life: 60, x: ox, y: oy - r * 0.3, r: 0, rot: 0, spikes: 0, vx: 0, vy: 0, tx: t.x, ty: t.y });
    }
    for (let i = 0; i < s.smoke; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const sp = 40 + Math.random() * 90;
      this.fx.push({
        kind: 'smoke', born: now, life: 600 + Math.random() * 500, x: ox + (Math.random() - 0.5) * 30, y: h - 10,
        r: 18 + Math.random() * 22, rot: 0, spikes: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      });
    }
    if (s.shake && !this.reduced && this.shakeTarget) {
      this.shakeTarget.classList.remove('shake');
      void this.shakeTarget.offsetWidth;
      this.shakeTarget.classList.add('shake');
    }
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  // Jam simulasi sendiri: maju sebesar dt × timeScale, jadi mengganti timeScale tidak membuat waktu meloncat.
  private sim = 0;
  private last = performance.now();
  private clock() {
    const n = performance.now();
    this.sim += (n - this.last) * this.timeScale;
    this.last = n;
    return this.sim;
  }

  private tick = () => {
    const now = this.clock();
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, innerWidth, innerHeight);
    this.fx = this.fx.filter((f) => now - f.born < f.life);
    for (const f of this.fx) {
      const t = (now - f.born) / f.life; // 0..1
      switch (f.kind) {
        case 'glow': this.drawGlow(f, t); break;
        case 'flash': this.drawFlash(f, t); break;
        case 'tracer': this.drawTracer(f, t); break;
        case 'smoke': this.drawSmoke(f, t, now); break;
      }
    }
    this.raf = this.fx.length ? requestAnimationFrame(this.tick) : 0;
    if (!this.raf) c.clearRect(0, 0, innerWidth, innerHeight);
  };

  private drawGlow(f: Fx, t: number) {
    const c = this.ctx;
    const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, Math.max(innerWidth, innerHeight));
    g.addColorStop(0, this.rgba(this.colors.mid, f.r * (1 - t)));
    g.addColorStop(1, this.rgba(this.colors.outer, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, innerWidth, innerHeight);
  }

  private drawFlash(f: Fx, t: number) {
    const c = this.ctx;
    const a = 1 - t * t;
    const r = f.r * (0.7 + 0.5 * t);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.translate(f.x, f.y);
    c.rotate(f.rot);
    // duri cahaya
    c.fillStyle = this.rgba(this.colors.mid, 0.85 * a);
    c.beginPath();
    for (let i = 0; i < f.spikes * 2; i++) {
      const ang = (i / (f.spikes * 2)) * Math.PI * 2;
      const rr = i % 2 === 0 ? r * (1 + Math.random() * 0.35) : r * 0.28;
      c.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    c.closePath();
    c.fill();
    // inti
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.75);
    g.addColorStop(0, this.rgba(this.colors.core, a));
    g.addColorStop(0.35, this.rgba(this.colors.mid, 0.9 * a));
    g.addColorStop(1, this.rgba(this.colors.outer, 0));
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r * 0.75, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  private drawTracer(f: Fx, t: number) {
    const c = this.ctx;
    const tx = f.tx!, ty = f.ty!;
    // segmen pendek yang melesat dari laras ke target
    const head = Math.min(1, t * 1.6), tail = Math.max(0, head - 0.35);
    const lerp = (k: number) => [f.x + (tx - f.x) * k, f.y + (ty - f.y) * k] as const;
    const [hx, hy] = lerp(head), [sx, sy] = lerp(tail);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.strokeStyle = this.rgba(this.tracer ?? this.colors.mid, 0.9 * (1 - t));
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(hx, hy); c.stroke();
    c.strokeStyle = this.rgba(this.colors.core, 1 - t);
    c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(hx, hy); c.stroke();
    c.restore();
  }

  private drawSmoke(f: Fx, t: number, now: number) {
    const c = this.ctx;
    const dt = (now - f.born) / 1000;
    const x = f.x + f.vx * dt, y = f.y + f.vy * dt;
    const r = f.r * (1 + t * 1.8);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, this.rgba(this.colors.smoke, 0.28 * (1 - t)));
    g.addColorStop(1, this.rgba(this.colors.smoke, 0));
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  private rgbCache = new Map<string, string>();
  private rgba(hex: string, a: number) {
    let rgb = this.rgbCache.get(hex);
    if (!rgb) {
      const n = parseInt(hex.replace('#', ''), 16);
      rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
      this.rgbCache.set(hex, rgb);
    }
    return `rgba(${rgb},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  }
}
