// Ubah replica/design/tokens.json menjadi src/ui/tokens.css (custom properties).
// Jangan edit tokens.css langsung: edit tokens.json lalu `npm run tokens`.
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../replica/design/tokens.json', import.meta.url);
const out = new URL('../src/ui/tokens.css', import.meta.url);
const t = JSON.parse(readFileSync(src, 'utf8'));

const hexToRgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const px = (v) => (typeof v === 'number' && v !== 0 ? `${v}px` : String(v));
const lines = [];
for (const [k, v] of Object.entries(t.color)) {
  lines.push(`--c-${k}: ${v};`, `--c-${k}-rgb: ${hexToRgb(v)};`);
}
for (const [k, v] of Object.entries(t.alpha)) lines.push(`--a-${k}: ${v};`);
for (const [k, v] of Object.entries(t.font)) lines.push(`--font-${k}: ${v};`);
for (const [k, v] of Object.entries(t.type)) {
  lines.push(`--fs-${k}: ${v.size}px;`, `--lh-${k}: ${v.line}px;`, `--fw-${k}: ${v.weight};`);
}
t.space.forEach((v, i) => lines.push(`--space-${i}: ${px(v)};`));
for (const [k, v] of Object.entries(t.radius)) lines.push(`--radius-${k}: ${px(v)};`);
for (const [k, v] of Object.entries(t.size)) lines.push(`--size-${k}: ${px(v)};`);
for (const [k, v] of Object.entries(t.glow)) lines.push(`--glow-${k}: ${v};`);
for (const [k, v] of Object.entries(t.shadow)) lines.push(`--shadow-${k}: ${v};`);
for (const [k, v] of Object.entries(t.motion)) lines.push(`--motion-${k}: ${v};`);

writeFileSync(
  out,
  `/* DIBUAT OTOMATIS dari replica/design/tokens.json oleh scripts/build-tokens.mjs. Jangan diedit. */\n:root {\n${lines.map((l) => '  ' + l).join('\n')}\n}\n`,
);
console.log(`tokens.css: ${lines.length} variabel`);
