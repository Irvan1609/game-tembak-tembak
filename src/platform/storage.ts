// Penyimpanan lokal bervesi. localStorage tersedia di browser dan di WebView Capacitor.
export interface Settings {
  sfxVolume: number;
  sensitivity: number;
  haptics: boolean;
  leftHanded: boolean;
  cameraEnabled: boolean;
}
export interface BestScore { score: number; wave: number; kills: number; accuracy: number; at: string }
export interface SaveV1 {
  version: 1;
  settings: Settings;
  bestScores: BestScore[];
  calibration?: { fovDeg: number };
  tutorialSeen: boolean;
}

const KEY = 'tembak-tembak/save';
export const DEFAULT_SETTINGS: Settings = { sfxVolume: 0.8, sensitivity: 1, haptics: true, leftHanded: false, cameraEnabled: true };
const fresh = (): SaveV1 => ({ version: 1, settings: { ...DEFAULT_SETTINGS }, bestScores: [], tutorialSeen: false });

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

/** Validasi data mentah; nilai yang rusak diganti default, tidak pernah melempar error. */
export function parseSave(raw: unknown): SaveV1 {
  const s = fresh();
  if (!raw || typeof raw !== 'object' || (raw as { version?: unknown }).version !== 1) return s;
  const r = raw as Partial<SaveV1>;
  const st = (r.settings ?? {}) as Partial<Settings>;
  s.settings = {
    sfxVolume: num(st.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
    sensitivity: num(st.sensitivity, 0.25, 3, DEFAULT_SETTINGS.sensitivity),
    haptics: bool(st.haptics, true),
    leftHanded: bool(st.leftHanded, false),
    cameraEnabled: bool(st.cameraEnabled, true),
  };
  if (Array.isArray(r.bestScores)) {
    s.bestScores = r.bestScores
      .filter((b): b is BestScore => !!b && typeof b.score === 'number' && typeof b.wave === 'number')
      .map((b) => ({ score: b.score, wave: b.wave, kills: num(b.kills, 0, 1e9, 0), accuracy: num(b.accuracy, 0, 1, 0), at: String(b.at ?? '') }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }
  if (r.calibration && typeof r.calibration.fovDeg === 'number') s.calibration = { fovDeg: num(r.calibration.fovDeg, 30, 100, 60) };
  s.tutorialSeen = bool(r.tutorialSeen, false);
  return s;
}

export function loadSave(): SaveV1 {
  try {
    return parseSave(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return fresh();
  }
}

export function writeSave(s: SaveV1) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* penyimpanan penuh / diblokir: game tetap jalan */
  }
}

/** Tambah skor; mengembalikan true bila masuk peringkat 1 (rekor baru). */
export function addScore(s: SaveV1, b: BestScore): boolean {
  const isRecord = !s.bestScores.length || b.score > s.bestScores[0].score;
  s.bestScores = [...s.bestScores, b].sort((x, y) => y.score - x.score).slice(0, 10);
  return isRecord && b.score > 0;
}
