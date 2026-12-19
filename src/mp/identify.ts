// MURNI: menebak pemain mana orang yang terlihat di kamera, dari tiga petunjuk:
//   1. warna baju (dibanding hasil scan/pilihan tiap pemain),
//   2. ingatan arah: di arah kompas mana pemain itu terakhir dikenali oleh HP ini,
//   3. siapa yang sedang menghadap balik ke penembak (kompas pemain itu ≈ arah ke penembak + 180°).
// Tiap petunjuk memberi skor log-likelihood; petunjuk yang tidak ada memberi skor netral yang sama
// untuk semua kandidat, jadi tidak memihak siapa pun.
import { sigDistance, type ColorSig } from './color-sig';
import { angDiff } from './compass';

export interface Candidate {
  id: string;
  sig: ColorSig | null;
  /** Arah kompas kamera pemain itu sekarang (dari host), null bila tidak ada kompas. */
  heading: number | null;
}

export interface Sighting {
  key: number;
  seen: ColorSig | null;
  /** Arah kompas dari penembak ke orang ini, null bila HP penembak tanpa kompas. */
  bearing: number | null;
}

export interface Memory {
  bearing: number;
  at: number;
}

export type Identity =
  | { kind: 'match'; id: string; margin: number }
  | { kind: 'none' }
  | { kind: 'ambiguous'; ids: [string, string] };

export const ID = {
  colorSigma: 14,
  neutralColor: -1,
  memSigmaBase: 12, // derajat
  memSigmaPerSec: 8, // ketidakpastian bertambah selama tidak terlihat
  memSigmaMax: 60,
  memMaxAgeMs: 20_000,
  neutralMemory: -1,
  facingSigma: 35,
  facingWeight: 1.5,
  neutralFacing: -0.75,
  floorTerm: -4.5,
  minScore: -5.5,
  minMargin: 1,
  /** Lebih ketat untuk label nama dan untuk memperbarui ingatan arah. */
  sureMargin: 1.5,
  /** Satu lawan: warna sejauh ini (≈2,5σ) bukan dia, kecuali kompas lawan menghadap balik ke penembak. */
  soloMaxColor: 35,
  /** Skor arah-hadap sebaik ini (selisih ≲ 25°) dianggap konfirmasi kompas. */
  facingConfirm: -0.3,
};

const gauss = (d: number, sigma: number) => Math.max(ID.floorTerm, -(d * d) / (2 * sigma * sigma));

export function score(s: Sighting, c: Candidate, mem: Memory | undefined, now: number) {
  let color = 0;
  if (s.seen) color = c.sig ? gauss(sigDistance(s.seen, c.sig), ID.colorSigma) : ID.neutralColor;

  let memory = ID.neutralMemory;
  if (s.bearing !== null && mem && now - mem.at < ID.memMaxAgeMs) {
    const sigma = Math.min(ID.memSigmaMax, ID.memSigmaBase + ((now - mem.at) / 1000) * ID.memSigmaPerSec);
    memory = gauss(angDiff(s.bearing, mem.bearing), sigma);
  }

  let facing = ID.neutralFacing;
  if (s.bearing !== null && c.heading !== null) {
    const d = angDiff(c.heading, s.bearing + 180);
    facing = -ID.facingWeight * (1 - Math.exp(-(d * d) / (2 * ID.facingSigma * ID.facingSigma)));
  }
  return { total: color + memory + facing, color, memory, facing };
}

/**
 * Cocokkan semua orang yang terlihat ke pemain, satu orang satu pemain (serakah: pasangan paling
 * yakin dulu). Dengan begitu "orang kiri pasti Budi" membantu menebak "orang kanan berarti Cici".
 */
export function assign(
  sightings: Sighting[],
  cands: Candidate[],
  memory: Map<string, Memory>,
  now: number,
  /** Warna baju pemilik HP ini. Ia tidak mungkin jadi lawannya sendiri (mis. HP dipinjam untuk menembak pemiliknya). */
  selfSig: ColorSig | null = null,
): Map<number, Identity> {
  const out = new Map<number, Identity>();
  if (!sightings.length) return out;
  if (cands.length === 0) {
    for (const s of sightings) out.set(s.key, { kind: 'none' });
    return out;
  }
  // Orang yang warnanya jelas lebih mirip pemilik HP daripada lawan mana pun: bukan target.
  const looksLikeSelf = (s: Sighting) => {
    if (!s.seen || !selfSig) return false;
    const mine = sigDistance(s.seen, selfSig);
    const theirs = Math.min(...cands.map((c) => (c.sig ? sigDistance(s.seen!, c.sig) : Infinity)));
    return gauss(mine, ID.colorSigma) - gauss(theirs, ID.colorSigma) >= ID.sureMargin;
  };
  const rest = sightings.filter((s) => {
    if (!looksLikeSelf(s)) return true;
    out.set(s.key, { kind: 'none' });
    return false;
  });
  sightings = rest;
  if (!sightings.length) return out;
  if (cands.length === 1) {
    // Satu lawan: orang yang terlihat dianggap dia, kecuali warnanya jelas lain dan kompas tidak membela.
    const c = cands[0];
    for (const s of sightings) {
      const sc = score(s, c, memory.get(c.id), now);
      const wrongColor = !!(s.seen && c.sig && sigDistance(s.seen, c.sig) > ID.soloMaxColor);
      const facingOk = s.bearing !== null && c.heading !== null && sc.facing >= ID.facingConfirm;
      out.set(s.key, wrongColor && !facingOk ? { kind: 'none' } : { kind: 'match', id: c.id, margin: Infinity });
    }
    return out;
  }
  const table = sightings.map((s) => cands.map((c) => score(s, c, memory.get(c.id), now).total));
  const freeS = new Set(sightings.map((_, i) => i)), freeC = new Set(cands.map((_, j) => j));
  while (freeS.size && freeC.size) {
    let best: { i: number; j: number; v: number; margin: number } | null = null;
    for (const i of freeS) {
      const row = [...freeC].map((j) => ({ j, v: table[i][j] })).sort((a, b) => b.v - a.v);
      const margin = row.length > 1 ? row[0].v - row[1].v : Infinity;
      if (!best || row[0].v + Math.min(margin, 3) > best.v + Math.min(best.margin, 3)) best = { i, j: row[0].j, v: row[0].v, margin };
    }
    if (!best) break;
    const s = sightings[best.i];
    if (best.v < ID.minScore) out.set(s.key, { kind: 'none' });
    else if (best.margin < ID.minMargin) {
      const row = [...freeC].sort((a, b) => table[best!.i][b] - table[best!.i][a]);
      out.set(s.key, { kind: 'ambiguous', ids: [cands[row[0]].id, cands[row[1]].id] });
    } else {
      out.set(s.key, { kind: 'match', id: cands[best.j].id, margin: best.margin });
      freeC.delete(best.j);
    }
    freeS.delete(best.i);
  }
  for (const s of sightings) if (!out.has(s.key)) out.set(s.key, { kind: 'none' });
  return out;
}

/** Arah dari penembak ke titik di gambar: kompas + sudut horizontal dari tengah frame kamera. */
export function bearingOf(heading: number | null, u: number, videoW: number, videoH: number, longSideFovDeg: number) {
  if (heading === null || !videoW || !videoH) return null;
  const f = Math.max(videoW, videoH) / 2 / Math.tan((longSideFovDeg * Math.PI) / 360);
  const off = (Math.atan(((u - 0.5) * videoW) / f) * 180) / Math.PI;
  return (((heading + off) % 360) + 360) % 360;
}
