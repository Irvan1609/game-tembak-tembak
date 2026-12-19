// MURNI: "tanda warna" baju pemain dalam ruang CIELAB, untuk menebak siapa orang yang kena tembak.
// Deteksi orang hanya tahu "ada orang"; warna baju membedakan satu pemain dari yang lain.

export interface ColorSig {
  L: number;
  a: number;
  b: number;
}

const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

/** sRGB 0..255 → CIELAB (D65). */
export function rgbToLab(r: number, g: number, b: number): ColorSig {
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fx = f(x), fy = f(y), fz = f(z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/** CIELAB → hex sRGB, untuk menampilkan contoh warna di lobby. */
export function labToHex({ L, a, b }: ColorSig): string {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
  const R = x * 3.2406 + y * -1.5372 + z * -0.4986;
  const G = x * -0.9689 + y * 1.8758 + z * 0.0415;
  const B = x * 0.0557 + y * -0.204 + z * 1.057;
  const g = (c: number) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  };
  return `#${g(R)}${g(G)}${g(B)}`;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Tanda warna dari piksel RGBA (mis. ImageData.data). Median per kanal tahan terhadap
 * logo, lipatan dan bayangan kecil di baju.
 */
export function signatureFromPixels(data: ArrayLike<number>, step = 1): ColorSig | null {
  const L: number[] = [], A: number[] = [], B: number[] = [];
  for (let i = 0; i + 3 < data.length; i += 4 * step) {
    if (data[i + 3] < 128) continue;
    const c = rgbToLab(data[i], data[i + 1], data[i + 2]);
    L.push(c.L); A.push(c.a); B.push(c.b);
  }
  if (L.length < 4) return null;
  return { L: median(L), a: median(A), b: median(B) };
}

/**
 * Jarak antar tanda. Kecerahan diberi bobot setengah karena paling berubah antara
 * kamera depan (saat scan) dan kamera belakang teman (saat menembak).
 */
export function sigDistance(p: ColorSig, q: ColorSig) {
  const dL = (p.L - q.L) * 0.5, da = p.a - q.a, db = p.b - q.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

export const MATCH_MAX_DIST = 42;
export const MATCH_MIN_GAP = 7;
export const TOO_SIMILAR = 18;

export type MatchResult =
  | { kind: 'match'; id: string; dist: number }
  | { kind: 'none' }
  | { kind: 'ambiguous'; ids: [string, string] };

/**
 * Siapa pemilik baju ini? Satu kandidat = pasti dia (tanpa perlu warna).
 * Lebih dari satu: yang terdekat, asal cukup dekat dan jelas lebih dekat dari yang kedua.
 */
export function matchSignature(seen: ColorSig | null, candidates: { id: string; sig: ColorSig | null }[]): MatchResult {
  if (candidates.length === 0) return { kind: 'none' };
  if (candidates.length === 1) return { kind: 'match', id: candidates[0].id, dist: 0 };
  if (!seen) return { kind: 'none' };
  const ranked = candidates
    .filter((c): c is { id: string; sig: ColorSig } => !!c.sig)
    .map((c) => ({ id: c.id, d: sigDistance(seen, c.sig) }))
    .sort((p, q) => p.d - q.d);
  if (!ranked.length || ranked[0].d > MATCH_MAX_DIST) return { kind: 'none' };
  if (ranked.length > 1 && ranked[1].d - ranked[0].d < MATCH_MIN_GAP) return { kind: 'ambiguous', ids: [ranked[0].id, ranked[1].id] };
  return { kind: 'match', id: ranked[0].id, dist: ranked[0].d };
}

/** Pasangan pemain yang warnanya terlalu mirip untuk dibedakan (peringatan di lobby). */
export function similarPairs(players: { id: string; sig: ColorSig | null }[]) {
  const out: [string, string][] = [];
  for (let i = 0; i < players.length; i++)
    for (let j = i + 1; j < players.length; j++) {
      const p = players[i].sig, q = players[j].sig;
      if (p && q && sigDistance(p, q) < TOO_SIMILAR) out.push([players[i].id, players[j].id]);
    }
  return out;
}

/** Warna baju umum untuk dipilih manual bila scan kamera depan tidak bisa. */
export const PRESET_SHIRTS: { label: string; rgb: [number, number, number] }[] = [
  { label: 'Merah', rgb: [200, 40, 45] },
  { label: 'Oranye', rgb: [235, 120, 30] },
  { label: 'Kuning', rgb: [235, 205, 50] },
  { label: 'Hijau', rgb: [45, 150, 70] },
  { label: 'Biru', rgb: [40, 80, 190] },
  { label: 'Ungu', rgb: [120, 60, 160] },
  { label: 'Merah muda', rgb: [235, 120, 170] },
  { label: 'Putih', rgb: [235, 235, 235] },
  { label: 'Abu-abu', rgb: [130, 130, 130] },
  { label: 'Hitam', rgb: [30, 30, 32] },
];
