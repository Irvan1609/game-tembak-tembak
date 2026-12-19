// MURNI: FOV vertikal kamera Three.js agar dunia 3D sejajar dengan video kamera
// yang ditampilkan dengan object-fit: cover.
//
// Asumsi: sisi PANJANG frame kamera HP mencakup kira-kira `longSideFovDeg` derajat
// (kamera utama HP umumnya 60–75°). Tidak ada API web yang memberi angka pasti, jadi
// nilainya bisa disetel pemain di pengaturan.
const DEG = Math.PI / 180;

export function coverVerticalFov(opts: {
  screenW: number;
  screenH: number;
  videoW: number | null;
  videoH: number | null;
  longSideFovDeg: number;
}): number {
  const { screenW, screenH, videoW, videoH, longSideFovDeg } = opts;
  if (!videoW || !videoH) return 70; // tanpa kamera: FOV nyaman untuk layar HP
  const longPx = Math.max(videoW, videoH);
  // fokus (dalam piksel video) dari FOV sisi panjang
  const f = longPx / 2 / Math.tan((longSideFovDeg * DEG) / 2);
  // object-fit: cover -> skala agar menutupi layar; bagian video yang terlihat:
  const scale = Math.max(screenW / videoW, screenH / videoH);
  const visibleH = screenH / scale; // tinggi video (px video) yang terlihat
  return (2 * Math.atan(visibleH / 2 / f)) / DEG;
}
