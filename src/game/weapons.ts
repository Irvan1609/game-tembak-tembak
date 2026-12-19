// MURNI: status senjata (amunisi, reload, laju tembak, burst) dan granat. Tidak menyentuh DOM atau Three.
import { DEFAULT_LOADOUT, GEAR, WEAPONS, type GearId, type Loadout, type WeaponDef, type WeaponId } from '../data/balance';

export interface WeaponState {
  mag: number;
  reloadStart: number;
  reloadUntil: number; // 0 = tidak reload
  lastShot: number;
  /** Sisa peluru burst yang belum keluar. */
  burstLeft: number;
}

export type FireResult = 'shot' | 'empty' | 'cooldown' | 'reloading' | 'semi-held';

export class Arsenal {
  /** Senjata yang dibawa: [utama, cadangan]. */
  readonly slots: WeaponId[];
  active: WeaponId;
  readonly state: Record<string, WeaponState>;
  readonly gear: GearId;
  gearLeft: number;
  private gearReadyAt = 0;

  constructor(loadout: Loadout = DEFAULT_LOADOUT) {
    const slots = [loadout.primary, loadout.secondary].filter((w, i, a) => a.indexOf(w) === i);
    this.slots = slots.length ? slots : [DEFAULT_LOADOUT.primary];
    this.active = this.slots[0];
    this.state = Object.fromEntries(
      this.slots.map((w) => [w, { mag: WEAPONS[w].magazine, reloadStart: 0, reloadUntil: 0, lastShot: -Infinity, burstLeft: 0 }]),
    );
    this.gear = loadout.gear;
    this.gearLeft = GEAR[loadout.gear].perGame;
  }

  get def(): WeaponDef {
    return WEAPONS[this.active];
  }
  get cur() {
    return this.state[this.active];
  }

  has(w: WeaponId) {
    return this.slots.includes(w);
  }

  /** Ganti senjata: reload dan sisa burst senjata lama dibatalkan. */
  select(w: WeaponId) {
    if (w === this.active || !this.has(w)) return false;
    const s = this.cur;
    s.reloadUntil = 0;
    s.burstLeft = 0;
    this.active = w;
    return true;
  }

  /** Senjata berikutnya di slot (dipakai tombol Q / ketuk dua kali). */
  next(): WeaponId {
    return this.slots[(this.slots.indexOf(this.active) + 1) % this.slots.length];
  }

  isReloading(now: number) {
    return this.cur.reloadUntil > now;
  }

  reloadProgress(now: number) {
    const s = this.cur;
    return s.reloadUntil > now ? (now - s.reloadStart) / (s.reloadUntil - s.reloadStart) : 0;
  }

  /** Mulai reload; false bila sudah penuh atau sedang reload. */
  reload(now: number) {
    const s = this.cur;
    if (s.reloadUntil > now || s.mag === this.def.magazine) return false;
    s.burstLeft = 0;
    s.reloadStart = now;
    s.reloadUntil = now + this.def.reloadMs;
    return true;
  }

  /** Dipanggil tiap frame: menyelesaikan reload yang sudah lewat waktunya. Mengembalikan true saat selesai. */
  tick(now: number) {
    const s = this.cur;
    if (s.reloadUntil && now >= s.reloadUntil) {
      s.mag = this.def.magazine;
      s.reloadUntil = 0;
      return true;
    }
    return false;
  }

  /** Burst masih punya peluru yang harus keluar walau tombol sudah dilepas. */
  get burstPending() {
    return this.cur.burstLeft > 0;
  }

  /**
   * Coba menembak. `fresh` = tombol baru ditekan (bukan ditahan).
   * Semi dan roket hanya pada tekanan baru; auto selama ditahan; burst: satu tekan = beberapa peluru.
   */
  tryFire(now: number, fresh: boolean): FireResult {
    const d = this.def, s = this.cur;
    if (s.reloadUntil > now) return 'reloading';
    if (d.fireMode === 'burst' && s.burstLeft > 0) {
      if (now - s.lastShot < (d.burstGapMs ?? 70)) return 'cooldown';
      if (s.mag <= 0) {
        s.burstLeft = 0;
        return 'empty';
      }
      s.mag--;
      s.burstLeft--;
      s.lastShot = now;
      return 'shot';
    }
    if (d.fireMode !== 'auto' && !fresh) return 'semi-held';
    if (now - s.lastShot < 1000 / d.fireRate) return 'cooldown';
    if (s.mag <= 0) return 'empty';
    s.mag--;
    s.lastShot = now;
    if (d.fireMode === 'burst') s.burstLeft = Math.min((d.burst ?? 3) - 1, s.mag);
    return 'shot';
  }

  /** Lempar granat; false bila habis atau masih jeda. */
  throwGear(now: number) {
    if (this.gearLeft <= 0 || now < this.gearReadyAt) return false;
    this.gearLeft--;
    this.gearReadyAt = now + GEAR[this.gear].cooldownMs;
    return true;
  }

  /** Untuk power-up / pengisian: tambah granat. */
  addGear(n: number) {
    this.gearLeft += n;
  }
}
