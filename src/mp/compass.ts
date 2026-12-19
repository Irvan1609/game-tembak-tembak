// Arah kompas kamera belakang (derajat dari utara magnet, searah jarum jam).
// Android Chrome: event 'deviceorientationabsolute' (alpha relatif utara).
// iOS Safari: webkitCompassHeading pada event 'deviceorientation' (butuh izin gerak dari tap).
// Tes: window.__heading (angka) menggantikan sensor.
import { Quaternion } from 'three';
import { deviceQuaternion, yawOf } from '../ar/orientation-math';

type PermissionFn = () => Promise<'granted' | 'denied' | 'default'>;
type OrientEvt = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };

const _q = new Quaternion();

/** MURNI: alpha absolut + beta/gamma → arah hadap kamera belakang, 0 = utara, 90 = timur. */
export function headingFromOrientation(alpha: number, beta: number, gamma: number, screenAngle = 0) {
  deviceQuaternion(alpha, beta, gamma, screenAngle, _q);
  const yawDeg = (yawOf(_q) * 180) / Math.PI; // positif = ke kiri (berlawanan jarum jam)
  return norm360(-yawDeg);
}

export const norm360 = (d: number) => ((d % 360) + 360) % 360;

/** Selisih sudut terkecil, 0..180. */
export function angDiff(a: number, b: number) {
  const d = Math.abs(norm360(a) - norm360(b));
  return d > 180 ? 360 - d : d;
}

const testHeading = () => (window as unknown as { __heading?: number }).__heading;

export class Compass {
  private value: number | null = null;
  private sin = 0;
  private cos = 0;
  private started = false;
  private lastAt = 0;
  source: 'absolute' | 'webkit' | 'none' = 'none';

  /**
   * Panggil langsung dari tap (iOS hanya menampilkan dialog izin dari gestur).
   * Resolve true bila data kompas masuk dalam 1,5 detik.
   */
  async start(): Promise<boolean> {
    if (typeof testHeading() === 'number') return true;
    if (!this.started) {
      this.started = true;
      const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: PermissionFn } | undefined;
      if (DOE && typeof DOE.requestPermission === 'function') {
        try {
          if ((await DOE.requestPermission()) !== 'granted') return false;
        } catch {
          return false;
        }
      }
      if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', this.onAbs as EventListener);
      addEventListener('deviceorientation', this.onRel as EventListener);
    }
    for (let i = 0; i < 30 && this.value === null; i++) await new Promise((r) => setTimeout(r, 50));
    return this.value !== null;
  }

  stop() {
    removeEventListener('deviceorientationabsolute', this.onAbs as EventListener);
    removeEventListener('deviceorientation', this.onRel as EventListener);
    this.started = false;
    this.value = null;
    this.source = 'none';
  }

  private onAbs = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    this.push(headingFromOrientation(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? 0), 'absolute');
  };

  private onRel = (e: OrientEvt) => {
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) {
      // iOS sudah mengoreksi kemiringan: saat HP tegak, ini arah kamera belakang
      this.push(e.webkitCompassHeading, 'webkit');
    } else if (e.absolute && e.alpha !== null && e.beta !== null && e.gamma !== null && this.source !== 'absolute') {
      this.push(headingFromOrientation(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? 0), 'absolute');
    }
  };

  /** Penghalusan sirkular (rata-rata vektor), supaya 359° → 1° tidak meloncat lewat 180°. */
  private push(deg: number, src: 'absolute' | 'webkit') {
    if (this.source === 'absolute' && src === 'webkit') return;
    this.source = src;
    const r = (deg * Math.PI) / 180, now = performance.now();
    const k = this.value === null || now - this.lastAt > 500 ? 1 : 0.25;
    this.lastAt = now;
    this.sin += (Math.sin(r) - this.sin) * k;
    this.cos += (Math.cos(r) - this.cos) * k;
    this.value = norm360((Math.atan2(this.sin, this.cos) * 180) / Math.PI);
  }

  /** Arah saat ini, atau null bila tidak ada kompas. */
  get heading(): number | null {
    const t = testHeading();
    if (typeof t === 'number') return norm360(t);
    return this.value;
  }
}
