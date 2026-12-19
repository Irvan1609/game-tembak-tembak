// Jeda saat tab disembunyikan / app ke background; tombol back Android = jeda; layar tetap menyala.
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export function onLifecycle(h: { hidden: () => void; visible: () => void; back: () => void }) {
  document.addEventListener('visibilitychange', () => (document.hidden ? h.hidden() : h.visible()));
  if (Capacitor.isNativePlatform()) {
    App.addListener('backButton', () => h.back()).catch(() => undefined);
  }
}

type WakeLockSentinel = { release: () => Promise<void> };
let lock: WakeLockSentinel | null = null;

/** Screen Wake Lock di web. Di APK, MainActivity memakai FLAG_KEEP_SCREEN_ON. */
export async function keepAwake(on: boolean) {
  const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinel> } }).wakeLock;
  if (!wl) return;
  try {
    if (on && !lock) lock = await wl.request('screen');
    if (!on && lock) {
      await lock.release();
      lock = null;
    }
  } catch {
    lock = null;
  }
}

export const isNative = () => Capacitor.isNativePlatform();
