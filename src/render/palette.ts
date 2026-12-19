// Warna 3D diambil dari tokens.css (custom property), supaya rebrand cukup mengubah tokens.json.
import { Color } from 'three';

const css = (name: string, fallback: string) =>
  (typeof document !== 'undefined' && getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim()) || fallback;

export function loadPalette() {
  const c = (n: string, f: string) => new Color(css(n, f));
  return {
    light: c('enemy-light', '#ff3df2'),
    shooter: c('enemy-shooter', '#ff8a1f'),
    armored: c('enemy-armored', '#c6ff2e'),
    boss: c('enemy-boss', '#ff2e4d'),
    hull: c('enemy-hull', '#1b2236'),
    eye: c('enemy-eye', '#fff7a8'),
    bolt: c('bolt', '#ff5a2e'),
    rocket: c('rocket', '#ffd166'),
    exCore: c('explosion-core', '#fff3c4'),
    exHot: c('explosion-hot', '#ffb02e'),
    exCool: c('explosion-cool', '#ff3d6e'),
    accent: c('accent', '#19e6ff'),
  };
}
export type Palette = ReturnType<typeof loadPalette>;
