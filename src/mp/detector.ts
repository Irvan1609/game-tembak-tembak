// Deteksi orang di gambar kamera belakang, di HP sendiri (MediaPipe ObjectDetector, model
// EfficientDet-Lite0 int8). Gambar kamera tidak pernah dikirim ke mana pun.
// Model dan wasm ikut di dalam build (public/mediapipe), jadi tetap jalan di APK tanpa CDN.

/** Kotak orang dalam koordinat video ternormalisasi 0..1. */
export interface Person {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  /** Hanya tes: id pemain yang "terlihat", melewati pencocokan warna. */
  testId?: string;
  /** Hanya tes: warna baju yang "terlihat" (menggantikan sampel dari gambar kamera palsu). */
  testSig?: { L: number; a: number; b: number };
}

export interface Detector {
  detect(video: HTMLVideoElement, now: number): Person[];
  close(): void;
}

const BASE = `${import.meta.env.BASE_URL}mediapipe/`;

/** Tes e2e mengisi window.__fakePeople; tanpa itu dipakai model sungguhan. */
const fakePeople = () => (window as unknown as { __fakePeople?: Person[] }).__fakePeople;

class FakeDetector implements Detector {
  detect() {
    return fakePeople() ?? [];
  }
  close() {}
}

async function fetchWithProgress(url: string, onProgress?: (p: number) => void) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`model ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress?.(Math.min(0.95, got / total));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

let shared: Promise<Detector> | null = null;

/** Muat sekali per sesi halaman; pemanggilan berikutnya memakai yang sama. */
export function loadDetector(onProgress?: (p: number) => void): Promise<Detector> {
  if (fakePeople()) return Promise.resolve(new FakeDetector());
  shared ??= (async () => {
    const [{ FilesetResolver, ObjectDetector }, model] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      fetchWithProgress(`${BASE}efficientdet_lite0.tflite`, onProgress),
    ]);
    const fileset = await FilesetResolver.forVisionTasks(`${BASE}wasm`);
    const make = (delegate: 'GPU' | 'CPU') =>
      ObjectDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model, delegate },
        runningMode: 'VIDEO',
        scoreThreshold: 0.35,
        maxResults: 6,
        categoryAllowlist: ['person'],
      });
    const od = await make('GPU').catch(() => make('CPU'));
    onProgress?.(1);
    let lastTs = 0;
    return {
      detect(video: HTMLVideoElement, now: number) {
        const vw = video.videoWidth, vh = video.videoHeight;
        if (!vw || !vh || video.readyState < 2) return [];
        const ts = Math.max(lastTs + 1, Math.round(now)); // stempel waktu harus naik
        lastTs = ts;
        const r = od.detectForVideo(video, ts);
        return r.detections
          .filter((d) => d.boundingBox)
          .map((d) => {
            const b = d.boundingBox!;
            return { x: b.originX / vw, y: b.originY / vh, w: b.width / vw, h: b.height / vh, score: d.categories[0]?.score ?? 0 };
          });
      },
      close() {
        od.close();
        shared = null;
      },
    } satisfies Detector;
  })();
  shared.catch(() => (shared = null));
  return shared;
}
