// Getar lewat @capacitor/haptics (native di APK; di web memakai navigator.vibrate bila ada).
import { Haptics, ImpactStyle } from '@capacitor/haptics';

let enabled = true;
let last = 0;

export function setHapticsEnabled(on: boolean) {
  enabled = on;
}

export function impact(kind: 'light' | 'medium' | 'heavy') {
  if (!enabled) return;
  const now = performance.now();
  if (kind === 'light' && now - last < 60) return; // SMG: jangan banjiri motor getar
  last = now;
  const style = kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
  Haptics.impact({ style }).catch(() => undefined);
}
