# Log build

Format: ID | tanggal | status | yang kurang | yang lebih sulit dari perkiraan.
Semua layar dibuat dalam satu commit MVP (bukan satu commit per layar) karena alur end-to-end
baru bisa dites setelah semuanya tersambung.

| ID | tanggal | status | yang kurang | lebih sulit dari perkiraan |
| --- | --- | --- | --- | --- |
| S01 Beranda | 2026-12-19 | selesai | — | — |
| S02 Izin | 2026-12-19 | selesai | — | Chromium baru juga punya `DeviceOrientationEvent.requestPermission`; harus dipanggil langsung dari tap sebelum `await` lain (aturan iOS) |
| S03 Kalibrasi | 2026-12-19 | selesai | — | teks di atas kamera terang butuh panel scrim |
| S04 Pilih senjata → S12 Gudang senjata | 2026-12-19 | selesai | — | daftar dibangun ulang setiap beli/pasang: fokus harus dikembalikan ke tombol yang sama (atau ke baris kredit) supaya pengguna keyboard tidak tersesat |
| S05 Arena Solo | 2026-12-19 | selesai | dengung drone, suara 3D penuh | blending aditif di canvas transparan meninggalkan bintik gelap di atas video (diperbaiki dengan blending kustom yang tidak menulis alfa) |
| S06 Boss | 2026-12-19 | selesai | 7 boss (bukan 11) | Pemecah terbelah jadi tiga saat hancur dan Kembar muncul berdua: bar darah boss menjumlahkan semua boss hidup |
| S07 Power-up | 2026-12-19 | selesai | — | kartu meluap di HP 390 px: kolom kisi `minmax(min(100%, 150px), 1fr)` |
| S13 Loker | 2026-12-19 | selesai | — | — |
| Latihan | 2026-12-19 | selesai | — | — |
| M3 Lobby (tim, aturan) / M4 Hasil (podium) / kartu tumbang | 2026-12-19 | selesai | deteksi skuad terdekat | kartu tumbang menutupi hitung mundur: hitung mundur dipindah ke kartu; label "Senjata" bentrok dengan grup tombol HUD di tes, jadi "Aturan senjata" |
| S08 Jeda | 2026-12-19 | selesai | — | — |
| S09 Hasil | 2026-12-19 | selesai | — | — |
| S10 Pengaturan | 2026-12-19 | selesai | — | — |
| S11 Skor | 2026-12-19 | selesai | — | — |
| Android | 2026-12-19 | selesai (debug) | APK rilis bertanda tangan, ikon & splash sendiri | Capacitor CLI 9 butuh Node 24; WebChromeClient bawaan sudah menangani izin kamera, jadi subclass hanya menolak mikrofon lalu meneruskan |

## Yang sudah dites

- **Unit (Vitest, 26 tes):** matematika orientasi (7 pose + kalibrasi), FOV cover, tabel gelombang, senjata (laju, semi vs otomatis, reload, ganti senjata), validasi penyimpanan.
- **E2E HP 390×844 (Playwright + kamera palsu Chromium + event orientasi sintetis + bot pembidik):**
  S01 → S02 → S03 → main sampai gelombang 6 (boss gelombang 5 dihancurkan dengan roket) → S08 → S10 → kalah → S09 → S11. 0 error konsol.
- **E2E desktop 1440×900:** hanya keyboard untuk menu, kamera ditolak → "Main tanpa kamera", sensor tidak ada → seret mouse, Spasi menembak (7 drone hancur), Esc jeda. 0 error konsol.
- **Android:** `cap sync` + `gradlew assembleDebug` berhasil; manifest final berisi CAMERA, VIBRATE, uses-feature kamera/giroskop (required=false), portrait.

## Yang BELUM dites

- Di HP sungguhan: arah sensor, kecocokan FOV dengan ruangan, performa/panas, suara, getar, dialog izin kamera Android di APK.
- iOS Safari sama sekali.
- Tingkat kesulitan dengan pemain manusia (bot membidik sempurna; dengan bot, darah masih 96 di gelombang 6).

## Catatan

- Ledakan memakai cahaya aditif: sangat jelas di ruangan gelap/sedang, tetapi kurang menonjol di atas latar sangat terang. Kandidat perbaikan: lapisan asap/serpihan gelap non-aditif.
- `window.__app` diekspos untuk tes dan debugging (chrome://inspect). Pertimbangkan dimatikan di build rilis.
