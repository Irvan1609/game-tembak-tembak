// Salin runtime wasm MediaPipe dari node_modules ke public/mediapipe/wasm supaya ikut di build
// (situs dan APK) tanpa bergantung pada CDN. Hanya varian non-module "vision" yang dipakai.
import { copyFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const dst = resolve(root, 'public/mediapipe/wasm');
mkdirSync(dst, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  const a = resolve(src, f), b = resolve(dst, f);
  if (existsSync(b) && statSync(b).size === statSync(a).size) continue;
  copyFileSync(a, b);
  console.log(`mediapipe: ${f}`);
}
