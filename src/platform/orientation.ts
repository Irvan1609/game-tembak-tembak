// Sumber arah pandang: sensor orientasi HP, atau seret mouse/jari sebagai cadangan (desktop,
// sensor ditolak, atau sensor tidak mengirim data).
import { Quaternion } from 'three';
import { applyYawOffset, deviceQuaternion, pitchOf, yawOf, yawPitchQuaternion } from '../ar/orientation-math';

export type OrientationResult = 'ok' | 'denied' | 'no-sensor';
type PermissionFn = () => Promise<'granted' | 'denied' | 'default'>;

const SENSOR_WAIT_MS = 1200;
const MAX_PITCH = Math.PI / 2 - 0.05;

export class OrientationSource {
  mode: 'sensor' | 'drag' = 'drag';
  /** Dikali radian per piksel saat menyeret. */
  sensitivity = 1;
  private raw = new Quaternion();
  private smooth = new Quaternion();
  private out = new Quaternion();
  private yawOffset = 0;
  private gotSample = false;
  private dragYaw = 0;
  private dragPitch = 0;
  private dragTarget: HTMLElement | null = null;
  private dragging: { id: number; x: number; y: number } | null = null;
  private keys = new Set<string>();

  /** Wajib dipanggil dari gestur (tap) agar iOS mau menampilkan dialog izin. */
  async request(): Promise<OrientationResult> {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: PermissionFn } | undefined;
    if (!DOE) return 'no-sensor';
    if (typeof DOE.requestPermission === 'function') {
      try {
        const r = await DOE.requestPermission();
        if (r !== 'granted') return 'denied';
      } catch {
        return 'denied';
      }
    }
    addEventListener('deviceorientation', this.onOrient);
    const ok = await this.waitForSample();
    if (ok) this.mode = 'sensor';
    else removeEventListener('deviceorientation', this.onOrient);
    return ok ? 'ok' : 'no-sensor';
  }

  private waitForSample() {
    return new Promise<boolean>((res) => {
      if (this.gotSample) return res(true);
      const t0 = performance.now();
      const check = () => {
        if (this.gotSample) return res(true);
        if (performance.now() - t0 > SENSOR_WAIT_MS) return res(false);
        setTimeout(check, 50);
      };
      check();
    });
  }

  private onOrient = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const angle = screen.orientation?.angle ?? ((window as unknown as { orientation?: number }).orientation ?? 0);
    deviceQuaternion(e.alpha, e.beta, e.gamma, angle, this.raw);
    if (!this.gotSample) this.smooth.copy(this.raw);
    this.gotSample = true;
  };

  /** Aktifkan kontrol seret (selalu tersedia; di mode sensor diabaikan). */
  enableDrag(el: HTMLElement) {
    this.dragTarget = el;
    el.addEventListener('pointerdown', this.onDown);
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
    addEventListener('keydown', this.onKey);
    addEventListener('keyup', this.onKey);
  }

  useDragMode() {
    removeEventListener('deviceorientation', this.onOrient);
    this.mode = 'drag';
  }

  private onDown = (e: PointerEvent) => {
    if (this.mode !== 'drag' || e.target !== this.dragTarget) return;
    this.dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  private onMove = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId !== this.dragging.id) return;
    const k = 0.005 * this.sensitivity;
    this.dragYaw += (e.clientX - this.dragging.x) * k;
    this.dragPitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.dragPitch + (e.clientY - this.dragging.y) * k));
    this.dragging.x = e.clientX;
    this.dragging.y = e.clientY;
  };
  private onUp = (e: PointerEvent) => {
    if (this.dragging?.id === e.pointerId) this.dragging = null;
  };
  private onKey = (e: KeyboardEvent) => {
    if (!e.key.startsWith('Arrow')) return;
    if (e.type === 'keydown') this.keys.add(e.key);
    else this.keys.delete(e.key);
  };

  /** Arah hadap saat ini dijadikan "depan". */
  calibrate() {
    if (this.mode === 'sensor') this.yawOffset = yawOf(this.raw);
    else this.dragYaw = 0;
  }

  /** Dipanggil tiap frame. Mengembalikan quaternion kamera (dihaluskan, sudah dikalibrasi). */
  update(dt: number): Quaternion {
    if (this.mode === 'sensor') {
      // penghalusan ringan: cukup untuk meredam getar tangan, tidak terasa telat
      const k = 1 - Math.exp(-dt * 30);
      this.smooth.slerp(this.raw, k);
      return applyYawOffset(this.smooth, this.yawOffset, this.out);
    }
    const speed = 1.6 * dt;
    if (this.keys.has('ArrowLeft')) this.dragYaw += speed;
    if (this.keys.has('ArrowRight')) this.dragYaw -= speed;
    if (this.keys.has('ArrowUp')) this.dragPitch = Math.min(MAX_PITCH, this.dragPitch + speed);
    if (this.keys.has('ArrowDown')) this.dragPitch = Math.max(-MAX_PITCH, this.dragPitch - speed);
    return yawPitchQuaternion(this.dragYaw, this.dragPitch, this.out);
  }

  get yaw() {
    return yawOf(this.out);
  }
  get pitch() {
    return pitchOf(this.out);
  }
}
