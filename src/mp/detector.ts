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
  /** Tidak menahan thread utama: hasil datang belakangan. */
  detect(video: HTMLVideoElement, now: number): Promise<Person[]>;
  close(): void;
}

/** Lebar frame yang dianalisis. Model hanya melihat 320×320, jadi frame 1280 px cuma membuang waktu. */
export const DETECT_WIDTH = 320;

const BASE = `${import.meta.env.BASE_URL}mediapipe/`;

/** Tes e2e mengisi window.__fakePeople; tanpa itu dipakai model sungguhan. */
const fakePeople = () => (window as unknown as { __fakePeople?: Person[] }).__fakePeople;

class FakeDetector implements Detector {
  async detect() {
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

const ready = (v: HTMLVideoElement) => v.videoWidth > 0 && v.videoHeight > 0 && v.readyState >= 2;
const smallSize = (v: HTMLVideoElement) => {
  const w = Math.min(DETECT_WIDTH, v.videoWidth);
  return { w, h: Math.max(1, Math.round((w * v.videoHeight) / v.videoWidth)) };
};

/** Utama: model di Web Worker, frame dikecilkan dulu oleh browser (createImageBitmap). */
async function workerDetector(model: Uint8Array): Promise<Detector> {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('no worker');
  const worker = new Worker(new URL('./detect.worker.ts', import.meta.url), { type: 'module' });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('worker timeout')), 30_000);
    worker.onerror = (e) => { clearTimeout(timer); reject(new Error(e.message || 'worker error')); };
    worker.onmessage = (e) => {
      if (e.data?.t === 'ready') { clearTimeout(timer); resolve(); }
      else if (e.data?.t === 'error') { clearTimeout(timer); reject(new Error(e.data.message)); }
    };
    const buf = model.slice().buffer;
    worker.postMessage({ t: 'init', wasm: new URL(`${BASE}wasm`, location.href).href, model: buf }, [buf]);
  }).catch((e) => { worker.terminate(); throw e; });

  const waiting = new Map<number, (p: Person[]) => void>();
  worker.onmessage = (e) => {
    if (e.data?.t !== 'result') return;
    waiting.get(e.data.ts)?.(e.data.people);
    waiting.delete(e.data.ts);
  };
  let lastTs = 0;
  return {
    async detect(video, now) {
      if (!ready(video)) return [];
      const { w, h } = smallSize(video);
      const bitmap = await createImageBitmap(video, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' });
      const ts = (lastTs = Math.max(lastTs + 1, Math.round(now))); // stempel waktu harus naik
      return new Promise<Person[]>((resolve) => {
        waiting.set(ts, resolve);
        worker.postMessage({ t: 'frame', bitmap, ts }, [bitmap]);
      });
    },
    close() {
      for (const r of waiting.values()) r([]);
      waiting.clear();
      worker.terminate();
      shared = null;
    },
  };
}

/** Cadangan bila worker tidak bisa dipakai: di thread utama, tetap dengan frame kecil. */
async function mainThreadDetector(model: Uint8Array): Promise<Detector> {
  const { FilesetResolver, ObjectDetector } = await import('@mediapipe/tasks-vision');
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
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  let lastTs = 0;
  return {
    async detect(video, now) {
      if (!ready(video)) return [];
      const { w, h } = smallSize(video);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.drawImage(video, 0, 0, w, h);
      const ts = (lastTs = Math.max(lastTs + 1, Math.round(now)));
      const r = od.detectForVideo(canvas, ts);
      return r.detections
        .filter((d) => d.boundingBox)
        .map((d) => {
          const b = d.boundingBox!;
          return { x: b.originX / w, y: b.originY / h, w: b.width / w, h: b.height / h, score: d.categories[0]?.score ?? 0 };
        });
    },
    close() {
      od.close();
      shared = null;
    },
  };
}

/** Muat sekali per sesi halaman; pemanggilan berikutnya memakai yang sama. */
export function loadDetector(onProgress?: (p: number) => void): Promise<Detector> {
  if (fakePeople()) return Promise.resolve(new FakeDetector());
  shared ??= (async () => {
    const model = await fetchWithProgress(`${BASE}efficientdet_lite0.tflite`, onProgress);
    const det = await workerDetector(model).catch((e) => {
      console.warn('[kitar] deteksi di worker gagal, pakai thread utama:', e);
      return mainThreadDetector(model);
    });
    onProgress?.(1);
    return det;
  })();
  shared.catch(() => (shared = null));
  return shared;
}
