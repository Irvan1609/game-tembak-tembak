// MURNI: konversi data sensor orientasi HP menjadi quaternion kamera Three.js.
// Konvensi dunia: +Y ke atas, kamera melihat ke -Z saat yaw = 0.
// Sumber rumus: spesifikasi W3C DeviceOrientation (urutan Z-X'-Y'' = alpha, beta, gamma),
// diubah ke kerangka kamera: euler(beta, alpha, -gamma, 'YXZ'), lalu putar -90° di X
// (kamera melihat keluar dari punggung HP, bukan ke atas), lalu koreksi rotasi layar.
import { Euler, Quaternion, Vector3 } from 'three';

const DEG = Math.PI / 180;
const Z = new Vector3(0, 0, 1);
const Y = new Vector3(0, 1, 0);
const Q_CAMERA = new Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90° di X
const _e = new Euler();
const _qs = new Quaternion();
const _v = new Vector3();

/** alpha/beta/gamma dalam derajat; screenAngle = screen.orientation.angle (0, 90, 180, 270). */
export function deviceQuaternion(alpha: number, beta: number, gamma: number, screenAngle: number, out = new Quaternion()) {
  _e.set(beta * DEG, alpha * DEG, -gamma * DEG, 'YXZ');
  out.setFromEuler(_e);
  out.multiply(Q_CAMERA);
  out.multiply(_qs.setFromAxisAngle(Z, -screenAngle * DEG));
  return out;
}

/** Arah hadap horizontal kamera (radian). 0 = -Z, positif = berputar ke kiri (ke -X). */
export function yawOf(q: Quaternion) {
  _v.set(0, 0, -1).applyQuaternion(q);
  return Math.atan2(-_v.x, -_v.z);
}

/** Sudut naik-turun (radian). Positif = melihat ke atas. */
export function pitchOf(q: Quaternion) {
  _v.set(0, 0, -1).applyQuaternion(q);
  return Math.asin(Math.max(-1, Math.min(1, _v.y)));
}

/** Putar quaternion di sumbu Y dunia (dipakai untuk kalibrasi "depan"). */
export function applyYawOffset(q: Quaternion, yawOffset: number, out = new Quaternion()) {
  _qs.setFromAxisAngle(Y, -yawOffset);
  return out.copy(_qs).multiply(q);
}

/** Quaternion dari yaw/pitch (untuk kontrol seret di desktop). */
export function yawPitchQuaternion(yaw: number, pitch: number, out = new Quaternion()) {
  _e.set(pitch, yaw, 0, 'YXZ');
  return out.setFromEuler(_e);
}
