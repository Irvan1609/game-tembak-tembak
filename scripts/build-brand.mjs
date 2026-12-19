// Membuat semua SVG brand KITAR dari satu sumber geometri. Warna dari tokens.json.
// Jalankan: node scripts/build-brand.mjs  (lalu node scripts/render-brand.cjs untuk PNG)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const tokens = JSON.parse(readFileSync(new URL('../replica/design/tokens.json', import.meta.url), 'utf8'));
const C = tokens.color;
const NEON = C.accent;      // magenta neon
const CORE = '#ffe3f5';     // inti tabung neon (hampir putih, kemerahan)
const BG = C.bg;
const BG2 = C['surface-raised'];
const FIRE = C.fire;

const r1 = (n) => Math.round(n * 100) / 100;
const pt = (cx, cy, r, deg) => [r1(cx + r * Math.cos((deg * Math.PI) / 180)), r1(cy + r * Math.sin((deg * Math.PI) / 180))];

// ---- tanda (mark): cincin terbuka berpanah = "berputar 360°", huruf K di dalamnya ----
// viewBox 0 0 100 100
function markPaths({ heavy = false } = {}) {
  const R = 38, a0 = -28, a1 = 262;                // busur 290°, celah di kanan atas
  const [sx, sy] = pt(50, 50, R, a0);
  const [ex, ey] = pt(50, 50, R, a1);
  const ring = `M${sx} ${sy} A${R} ${R} 0 1 1 ${ex} ${ey}`;
  // kepala panah di ujung busur, mengarah searah putaran (searah jarum jam)
  const t = (a1 * Math.PI) / 180, tx = -Math.sin(t), ty = Math.cos(t), nx = Math.cos(t), ny = Math.sin(t);
  const L = heavy ? 13 : 11, W = heavy ? 10 : 9;
  const tip = [r1(ex + tx * L * 0.9), r1(ey + ty * L * 0.9)];
  const b1 = [r1(ex + nx * W), r1(ey + ny * W)], b2 = [r1(ex - nx * W), r1(ey - ny * W)];
  const arrow = `M${b1[0]} ${b1[1]} L${tip[0]} ${tip[1]} L${b2[0]} ${b2[1]}`;
  const k = heavy
    ? 'M38 30 V70 M64 30 L42 52 M48 46 L64 70'
    : 'M39 31 V69 M63 31 L43 52 M49 46 L63 69';
  return { ring, arrow, k };
}

// ---- huruf KITAR sebagai tabung neon (tinggi 100) ----
const GLYPHS = {
  K: { w: 58, d: 'M0 0 V100 M58 0 L6 58 M22 40 L58 100' },
  I: { w: 0, d: 'M0 0 V100' },
  T: { w: 64, d: 'M0 0 H64 M32 0 V100' },
  A: { w: 66, d: 'M0 100 L33 0 L66 100 M13 62 H53' },
  R: { w: 60, d: 'M0 100 V0 H34 A25 25 0 0 1 34 50 H0 M30 50 L60 100' },
};
function wordPath(word, gap = 26) {
  let x = 0; const parts = [];
  for (const ch of word) {
    const g = GLYPHS[ch];
    parts.push(g.d.replace(/([MLHVA])([^MLHVA]*)/g, (_, cmd, args) => {
      const n = args.trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (cmd === 'H') return `H${n[0] + x} `;
      if (cmd === 'V') return `V${n[0]} `;
      if (cmd === 'A') return `A${n[0]} ${n[1]} ${n[2]} ${n[3]} ${n[4]} ${n[5] + x} ${n[6]} `;
      return `${cmd}${n[0] + x} ${n[1]} `;
    }));
    x += g.w + gap;
  }
  return { d: parts.join('').trim(), w: x - gap };
}

const glowFilter = (id, std) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="${std}" result="b"/>
    <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>`;

// tabung neon: lapisan glow berwarna + inti terang
function neon(d, { sw, filter, core = true }) {
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${d}" stroke="${NEON}" stroke-width="${sw}" ${filter ? `filter="url(#${filter})"` : ''}/>
    ${core ? `<path d="${d}" stroke="${CORE}" stroke-width="${r1(sw * 0.38)}"/>` : ''}
  </g>`;
}

function markGroup({ heavy = false, filter = 'glow', sw = 7 } = {}) {
  const m = markPaths({ heavy });
  return neon(`${m.ring} ${m.arrow}`, { sw, filter }) + neon(m.k, { sw, filter });
}

const svg = (w, h, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}">
  <title>${title}</title>
${body}
</svg>
`;

const out = {};

// 1. tanda saja, latar transparan
out['brand/kitar-mark.svg'] = svg(100, 100, `  <defs>${glowFilter('glow', 2.2)}</defs>\n  ${markGroup()}`, 'KITAR');

// 2. logo horizontal: tanda + tulisan
{
  const wp = wordPath('KITAR');
  const s = 0.62, wx = 128, wy = 50 - 50 * s;
  const W = Math.ceil(wx + wp.w * s + 14);
  out['brand/kitar-logo.svg'] = svg(W, 100, `  <defs>${glowFilter('glow', 2.2)}${glowFilter('glowW', 3.4)}</defs>
  ${markGroup()}
  <g transform="translate(${wx} ${r1(wy)}) scale(${s})">${neon(wp.d, { sw: 11, filter: 'glowW' })}</g>`, 'KITAR');
  // versi di atas latar gelap (untuk README / pratinjau)
  out['brand/kitar-logo-dark.svg'] = svg(W + 40, 140, `  <defs>${glowFilter('glow', 2.2)}${glowFilter('glowW', 3.4)}</defs>
  <rect width="100%" height="100%" rx="18" fill="${BG}"/>
  <g transform="translate(20 20)">${markGroup()}
  <g transform="translate(${wx} ${r1(wy)}) scale(${s})">${neon(wp.d, { sw: 11, filter: 'glowW' })}</g></g>`, 'KITAR');
}

// 3. ikon aplikasi 1024, tanpa transparansi
const iconBg = (id) => `<radialGradient id="${id}" cx="50%" cy="42%" r="70%">
    <stop offset="0" stop-color="${BG2}"/><stop offset="1" stop-color="${BG}"/></radialGradient>`;
out['brand/kitar-app-icon.svg'] = svg(1024, 1024, `  <defs>${iconBg('bg')}${glowFilter('glow', 2.6)}</defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="translate(152 152) scale(7.2)">${markGroup({ heavy: true, sw: 8 })}</g>`, 'KITAR');

// 4. foreground ikon adaptif Android (108dp, zona aman 66dp di tengah) — transparan
out['brand/kitar-adaptive-fg.svg'] = svg(432, 432, `  <defs>${glowFilter('glow', 2.4)}</defs>
  <g transform="translate(91 91) scale(2.5)">${markGroup({ heavy: true, sw: 8 })}</g>`, 'KITAR');

// 5. favicon: tanpa filter, garis tebal, terbaca di 16px
out['public/favicon.svg'] = svg(100, 100, `  <rect width="100" height="100" rx="22" fill="${BG}"/>
  ${(() => { const m = markPaths({ heavy: true }); return `<g fill="none" stroke="${NEON}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path d="${m.ring} ${m.arrow}"/><path d="${m.k}"/></g>`; })()}`, 'KITAR');

// 6. gambar sosial 1200x630
{
  const wp = wordPath('KITAR');
  const s = 1.5, ww = wp.w * s;
  out['brand/kitar-social.svg'] = svg(1200, 630, `  <defs>${glowFilter('glow', 2.2)}${glowFilter('glowW', 3)}
    <radialGradient id="bg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${BG2}"/><stop offset="1" stop-color="${BG}"/></radialGradient></defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <g opacity="0.35" fill="none" stroke="${FIRE}" stroke-width="2">
    <circle cx="600" cy="300" r="250" stroke-dasharray="4 14"/>
  </g>
  <g transform="translate(${r1(600 - (ww + 260) / 2)} 160) scale(2.3)">${markGroup()}</g>
  <g transform="translate(${r1(600 - (ww + 260) / 2 + 260)} 200) scale(${s})">${neon(wp.d, { sw: 11, filter: 'glowW' })}</g>
  <text x="600" y="520" text-anchor="middle" font-family="Rajdhani, 'Arial Narrow', sans-serif" font-weight="700" font-size="40" letter-spacing="6" fill="${C.text}">PUTAR BADAN. HALAU DRONE.</text>`, 'KITAR — game tembak AR');
}

// 6b. grafis fitur Google Play 1024x500 (tanpa transparansi)
{
  const wp = wordPath('KITAR');
  const s = 0.95, ww = wp.w * s, x0 = (1024 - (ww + 175)) / 2;
  out['brand/kitar-feature-graphic.svg'] = svg(1024, 500, `  <defs>${glowFilter('glow', 2.2)}${glowFilter('glowW', 3)}
    <radialGradient id="bg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${BG2}"/><stop offset="1" stop-color="${BG}"/></radialGradient></defs>
  <rect width="1024" height="500" fill="url(#bg)"/>
  <g transform="translate(${r1(x0)} 135) scale(1.5)">${markGroup()}</g>
  <g transform="translate(${r1(x0 + 175)} 155) scale(${s})">${neon(wp.d, { sw: 11, filter: 'glowW' })}</g>
  <text x="512" y="400" text-anchor="middle" font-family="Rajdhani, 'Arial Narrow', sans-serif" font-weight="700" font-size="34" letter-spacing="5" fill="${C.text}">PUTAR BADAN. HALAU DRONE.</text>`, 'KITAR');
}

// 7. splash Android (dirender ke banyak ukuran; ukuran dasar potret)
out['brand/kitar-splash.svg'] = svg(1280, 1920, `  <defs>${glowFilter('glow', 2.2)}</defs>
  <rect width="1280" height="1920" fill="${BG}"/>
  <g transform="translate(440 760) scale(4)">${markGroup()}</g>`, 'KITAR');

out['public/brand/kitar-logo.svg'] = out['brand/kitar-logo.svg']; // dipakai layar beranda

for (const [p, s] of Object.entries(out)) {
  mkdirSync(new URL(`../${p.split('/').slice(0, -1).join('/')}/`, import.meta.url), { recursive: true });
  writeFileSync(new URL(`../${p}`, import.meta.url), s);
  console.log('tulis', p);
}
