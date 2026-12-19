import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { applyYawOffset, deviceQuaternion, pitchOf, yawOf, yawPitchQuaternion } from '../../src/ar/orientation-math';

const fwd = (q: Quaternion) => new Vector3(0, 0, -1).applyQuaternion(q);
const up = (q: Quaternion) => new Vector3(0, 1, 0).applyQuaternion(q);
const close = (v: Vector3, x: number, y: number, z: number) => {
  expect(v.x).toBeCloseTo(x, 5);
  expect(v.y).toBeCloseTo(y, 5);
  expect(v.z).toBeCloseTo(z, 5);
};

describe('deviceQuaternion', () => {
  it('HP tegak (portrait) menghadap utara: kamera ke -Z, atas = +Y', () => {
    const q = deviceQuaternion(0, 90, 0, 0);
    close(fwd(q), 0, 0, -1);
    close(up(q), 0, 1, 0);
  });

  it('HP rebah di meja, layar ke atas: kamera melihat ke bawah', () => {
    close(fwd(deviceQuaternion(0, 0, 0, 0)), 0, -1, 0);
  });

  it('HP tegak dibalik layar ke bawah (beta 180, rebah): kamera melihat ke atas', () => {
    close(fwd(deviceQuaternion(0, 180, 0, 0)), 0, 1, 0);
  });

  it('alpha 90 = berputar ke kiri: kamera melihat ke -X', () => {
    close(fwd(deviceQuaternion(90, 90, 0, 0)), -1, 0, 0);
  });

  it('alpha 180 = berbalik: kamera melihat ke +Z', () => {
    close(fwd(deviceQuaternion(180, 90, 0, 0)), 0, 0, 1);
  });

  it('HP dimiringkan ke atas 30°: pitch +30°', () => {
    expect(pitchOf(deviceQuaternion(0, 120, 0, 0))).toBeCloseTo(Math.PI / 6, 5);
  });

  it('landscape (layar diputar 90°) tetap punya atas = +Y', () => {
    // HP diputar ke kiri jadi landscape, tegak: gamma = -90 menurut spesifikasi, beta 0
    const q = deviceQuaternion(0, 0, -90, 90);
    close(up(q), 0, 1, 0);
  });
});

describe('yaw & kalibrasi', () => {
  it('yawOf mengikuti alpha', () => {
    expect(yawOf(deviceQuaternion(45, 90, 0, 0))).toBeCloseTo(Math.PI / 4, 5);
  });

  it('applyYawOffset menjadikan arah sekarang sebagai depan (yaw 0)', () => {
    const q = deviceQuaternion(130, 90, 0, 0);
    const fixed = applyYawOffset(q, yawOf(q));
    expect(yawOf(fixed)).toBeCloseTo(0, 5);
    expect(pitchOf(fixed)).toBeCloseTo(pitchOf(q), 5);
  });

  it('yawPitchQuaternion cocok dengan yawOf/pitchOf', () => {
    const q = yawPitchQuaternion(1.2, -0.4);
    expect(yawOf(q)).toBeCloseTo(1.2, 5);
    expect(pitchOf(q)).toBeCloseTo(-0.4, 5);
  });
});
