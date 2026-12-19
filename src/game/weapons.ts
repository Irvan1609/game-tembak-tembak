// MURNI: status senjata (amunisi, reload, laju tembak). Tidak menyentuh DOM atau Three.
import { WEAPONS, WEAPON_ORDER, type WeaponClass } from '../data/balance';

export interface WeaponState {
  mag: number;
  reloadStart: number;
  reloadUntil: number; // 0 = tidak reload
  lastShot: number;
}

export type FireResult = 'shot' | 'empty' | 'cooldown' | 'reloading' | 'semi-held';

export class Arsenal {
  active: WeaponClass = 'pistol';
  readonly state: Record<WeaponClass, WeaponState>;

  constructor() {
    this.state = Object.fromEntries(
      WEAPON_ORDER.map((w) => [w, { mag: WEAPONS[w].magazine, reloadStart: 0, reloadUntil: 0, lastShot: -Infinity }]),
    ) as Record<WeaponClass, WeaponState>;
  }

  get def() {
    return WEAPONS[this.active];
  }
  get cur() {
    return this.state[this.active];
  }

  /** Ganti senjata: reload senjata lama dibatalkan. */
  select(w: WeaponClass) {
    if (w === this.active) return false;
    const s = this.cur;
    s.reloadUntil = 0;
    this.active = w;
    return true;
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

  /**
   * Coba menembak. `fresh` = tombol baru ditekan (bukan ditahan).
   * Senjata semi dan roket hanya menembak pada tekanan baru; SMG menembak selama ditahan.
   */
  tryFire(now: number, fresh: boolean): FireResult {
    const d = this.def, s = this.cur;
    if (d.fireMode !== 'auto' && !fresh) return 'semi-held';
    if (s.reloadUntil > now) return 'reloading';
    if (now - s.lastShot < 1000 / d.fireRate) return 'cooldown';
    if (s.mag <= 0) return 'empty';
    s.mag--;
    s.lastShot = now;
    return 'shot';
  }
}
