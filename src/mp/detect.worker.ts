// Deteksi orang di thread terpisah, supaya video kamera dan bidikan di thread utama tidak
// tersendat menunggu model. Menerima frame kecil (ImageBitmap) dan mengirim balik kotak orang.
import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';

type In =
  | { t: 'init'; wasm: string; model: ArrayBuffer }
  | { t: 'frame'; bitmap: ImageBitmap; ts: number };

let od: ObjectDetector | null = null;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

self.onmessage = async (e: MessageEvent<In>) => {
  const m = e.data;
  if (m.t === 'init') {
    try {
      const fileset = await FilesetResolver.forVisionTasks(m.wasm);
      // Worker modul tidak punya importScripts, dan import() menyembunyikan ModuleFactory milik
      // skrip pemuat wasm. Jalankan skripnya sebagai skrip global agar ModuleFactory ada.
      const g = self as unknown as { ModuleFactory?: unknown };
      if (!g.ModuleFactory) {
        const res = await fetch(fileset.wasmLoaderPath);
        if (!res.ok) throw new Error(`wasm loader ${res.status}`);
        (0, eval)(`${await res.text()}\n;self.ModuleFactory = ModuleFactory;`);
      }
      const model = new Uint8Array(m.model);
      const make = (delegate: 'GPU' | 'CPU') =>
        ObjectDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetBuffer: model, delegate },
          runningMode: 'VIDEO',
          scoreThreshold: 0.35,
          maxResults: 6,
          categoryAllowlist: ['person'],
        });
      let delegate: 'GPU' | 'CPU' = 'GPU';
      od = await make('GPU').catch(() => ((delegate = 'CPU'), make('CPU')));
      post({ t: 'ready', delegate });
    } catch (err) {
      post({ t: 'error', message: (err as Error)?.message ?? String(err) });
    }
    return;
  }
  const { bitmap, ts } = m;
  try {
    if (!od) throw new Error('belum siap');
    const w = bitmap.width, h = bitmap.height;
    const r = od.detectForVideo(bitmap, ts);
    const people = r.detections
      .filter((d) => d.boundingBox)
      .map((d) => {
        const b = d.boundingBox!;
        return { x: b.originX / w, y: b.originY / h, w: b.width / w, h: b.height / h, score: d.categories[0]?.score ?? 0 };
      });
    post({ t: 'result', ts, people });
  } catch (err) {
    post({ t: 'result', ts, people: [], error: (err as Error)?.message ?? String(err) });
  } finally {
    bitmap.close();
  }
};
