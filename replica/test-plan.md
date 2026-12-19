# Rencana tes: KITAR

Build: 9dc210f  Tanggal: 2026-12-19  Lingkungan: build produksi + `vite preview` (HTTPS lokal),
Chromium dengan kamera palsu (`--use-fake-device-for-media-stream`) dan sensor gerak sintetis
(event `deviceorientation` dari `e2e/fixtures.ts`). Tidak ada data awal; tiap tes mulai dari penyimpanan kosong.

Jalankan: `npm run e2e` (atau `npx playwright test`). CI: `.github/workflows/e2e.yml`.

Setiap tes otomatis juga gagal kalau ada **error konsol, error halaman, atau respons 5xx**, dan
layar-layar utama dipindai **axe** (WCAG 2.1 A/AA) setelah animasi masuk selesai.

Hook uji: tes membaca/menggerakkan game lewat `window.__app.debug` (sudah ada untuk debugging),
misalnya bot pembidik, lompat ke gelombang 5, atau kalah seketika. Semua klik pemain memakai role
dan label (`getByRole('button', { name: 'Tembak' })`), bukan kelas CSS.

## F01 Pemain baru mulai main (S01 → S02 → S03 → S05)

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| F01-H1 | jalur mulus | Main → Izinkan → Mulai | video kamera aktif, HUD tampil, axe bersih di S01/S02/S03/S05 | e2e | lolos (setelah BUG-002, 003) |
| F01-N1 | negatif: kamera ditolak | tolak kamera | pesan "Kamera tidak aktif" (role alert) + "Coba lagi" + "Main tanpa kamera"; main dengan latar gelap | e2e | lolos |
| F01-N2 | negatif: sensor ditolak | izin sensor ditolak | layar menawarkan "Lanjut", kalibrasi menyebut mode seret, bisa main | e2e | lolos |
| F01-E1 | tepi: laptop tanpa sensor | seret mouse, Spasi | arah pandang berubah, tembakan tercatat | e2e (desktop) | lolos |
| F01-E2 | tepi: http | buka tanpa konteks aman | peringatan di beranda | e2e | lolos |
| F01-E3 | tepi: browser in-app | UA Instagram | saran buka di Chrome/Safari | e2e | lolos |
| F01-E4 | tepi: hanya keyboard | Enter, Enter, Enter, Esc | fokus pindah ke tombol utama tiap layar; Esc menjeda | e2e (desktop) | lolos |
| F01-E5 | tepi: kembali | Kembali di layar izin | kembali ke beranda | e2e | lolos |
| F01-E6 | tepi: muat ulang saat main | reload | beranda, tanpa error | e2e | lolos |
| F01-E7 | tepi: lebar HP | 390 px dan 320 px | tanpa scroll horizontal; tombol tembak tidak menutupi tombol senjata | e2e | lolos |
| F01-M1 | manual | iPhone Safari: dialog izin gerak muncul dari tap "Izinkan" | dialog iOS muncul, bidikan mengikuti HP | manual | **belum** |
| F01-M2 | manual | APK Android: dialog izin kamera sistem | dialog Android muncul sekali, kamera tampil | manual | **belum** |

## F02 Satu run Solo

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| F02-H1 | jalur mulus | bot membersihkan gelombang 1 | gelombang 2 mulai, skor & jumlah drone hancur naik | e2e | lolos |
| F02-E1 | tepi: drone di belakang | putar 180° | panah tepi terlihat | e2e | lolos |
| F02-E2 | tepi: pindah tab | `visibilitychange` hidden | otomatis jeda, waktu game berhenti, axe S08 | e2e | lolos |
| F02-E3 | tepi: sensor bergeser | Jeda → "Jadikan arah ini depan" | arah sekarang jadi depan (yaw ≈ 0) | e2e | lolos |
| F02-E4 | boss | lompat ke gelombang 5, bot dengan roket | banner "Boss mendekat", bar darah boss, axe S06, "Boss tumbang" + perisai penuh, gelombang 6 | e2e | lolos (setelah BUG-005) |
| F02-E5 | akhir run | kalah | layar hasil, "Rekor baru!", skor tersimpan, axe S09 | e2e | lolos |
| F02-E6 | tepi: lanskap | viewport 844×390 | tombol tembak & senjata tetap di layar, tanpa scroll | e2e | lolos |
| F02-M1 | manual | 10 menit di HP kelas menengah | tidak panas berlebihan, fps stabil | manual | **belum** |
| F02-M2 | manual | telepon masuk saat main (APK) | game terjeda | manual | **belum** |

## F03 Ganti senjata

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| F03-H1 | jalur mulus | ketuk SMG lalu Roket | `aria-pressed` pindah, senjata aktif berganti | e2e | lolos (setelah BUG-003) |
| F03-E1 | tepi: keyboard | 2, Q, 1, Spasi, R | ganti senjata, isi ulang dimulai | e2e (desktop) | lolos |
| F03-E2 | tepi: ganti saat isi ulang | tembak, isi ulang pistol, ganti ke SMG | SMG langsung bisa menembak | e2e | lolos |
| F03-E3 | tepi: roket masih terbang | tembak roket, ganti ke pistol | roket tetap meledak, tanpa error | e2e | lolos |

## F04 Main lagi

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| F04-H1 | jalur mulus | kalah → "Satu ronde lagi" | izin tidak ditanya ulang; skor 0, darah 100, pistol | e2e | lolos |
| F04-H2 | jumlah klik | hitung klik sampai bermain | 1 klik (recon) | e2e | lolos (setelah BUG-004) |

## F05 Pulihkan izin yang ditolak

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| F05-H1 | jalur mulus | kamera ditolak → izinkan di browser → "Coba lagi" | kalibrasi → bermain dengan kamera aktif | e2e | lolos (setelah BUG-001) |
| F05-M1 | manual | izin diblokir permanen di Chrome Android | petunjuk (ikon gembok) cukup jelas untuk membukanya lagi | manual | **belum** |

## S10 Pengaturan / S11 Skor

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| S10-H1 | jalur mulus | mode kidal + volume, muat ulang | tersimpan; tombol tembak di kiri; axe S10 | e2e | lolos |
| S10-E1 | tepi | matikan kamera dari menu jeda | latar jadi gelap, kembali ke Jeda | e2e | lolos |
| S10-E2 | tepi: data rusak | simpanan JSON rusak | game tetap jalan, skor kosong | e2e | lolos |
| S11-E1 | kosong | buka Skor tanpa data | "Belum ada skor…", axe | e2e | lolos |
| S11-H1 | terisi | skor 1.234 | tampil di daftar dan "Skor terbaik" di beranda (format id-ID), axe | e2e | lolos |

## Situs

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| SITE ×3 | setiap halaman | /tentang/, /privasi/, /ketentuan/ | h1, tanpa scroll horizontal, axe bersih | e2e | lolos |
| SITE-H1 | navigasi | landing → privasi → ketentuan → Main | sampai di beranda game | e2e | lolos |
| SITE-E1 | keyboard, 1440 px | Tab, buka tanya jawab dengan Enter | tautan lewati-ke-isi, jawaban terbuka, axe | e2e (desktop) | lolos |

## Tidak berlaku

Tidak ada akun, data pengguna lain, server, pembayaran, email, atau zona waktu, jadi kasus
"data pengguna kedua", "sesi kedaluwarsa", "kartu ditolak", dan "zona waktu" tidak berlaku. Jaringan
lambat/offline: game tidak memakai jaringan setelah termuat. Uji muat pertama dengan jaringan lambat
belum dilakukan (masuk daftar manual).

## Daftar manual untuk pemilik (butuh HP sungguhan)

1. Android Chrome via HTTPS: izin kamera + sensor, drone "diam di tempatnya" saat HP diputar
   (kalau tidak, atur "Lebar pandang kamera" dan catat nilai yang pas: ini fitur wajib yang tersisa).
2. iPhone Safari: dialog izin gerak, bidikan, suara setelah ketukan pertama.
3. APK debug: dialog izin kamera, getar saat menembak, tombol Kembali Android menjeda/melanjutkan.
4. Suara: semua efek terdengar, volume di pengaturan berpengaruh.
5. 10 menit main: panas, baterai, fps.
6. Muat pertama di 4G lambat: berapa detik sampai tombol Main muncul.
