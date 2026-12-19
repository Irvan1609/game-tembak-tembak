// Warna 3D diambil dari tokens.css (custom property), supaya rebrand cukup mengubah tokens.json.
import { Color } from 'three';
import tokens from '../../replica/design/tokens.json';

const T = tokens.color as Record<string, string>;

const css = (name: string, fallback: string) =>
  (typeof document !== 'undefined' && getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim()) || fallback;

export function loadPalette() {
  const c = (n: string) => new Color(css(n, T[n]));
  return {
    light: c('enemy-light'),
    shooter: c('enemy-shooter'),
    armored: c('enemy-armored'),
    boss: c('enemy-boss'),
    charger: c('enemy-charger'),
    ambusher: c('enemy-ambusher'),
    hull: c('enemy-hull'),
    eye: c('enemy-eye'),
    bolt: c('bolt'),
    rocket: c('rocket'),
    exCore: c('explosion-core'),
    exHot: c('explosion-hot'),
    exCool: c('explosion-cool'),
    accent: c('accent'),
  };
}
export type Palette = ReturnType<typeof loadPalette>;
