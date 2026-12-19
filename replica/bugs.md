# Bug: KITAR

Ditemukan oleh suite e2e (`e2e/`) pada 2026-12-19, Chromium headless (Playwright 1.63), 390 px (mobile) dan
1440 px (desktop). Setiap perbaikan punya tes yang gagal dulu, lalu lolos setelah diperbaiki.
Ringkasan: 5 bug (S1: 0, S2: 1, S3: 4, S4: 0), **semua sudah diperbaiki**.

### BUG-001: "Coba lagi" setelah kamera ditolak membuat halaman error

- Severity: S2
- Flow / case: F05 / F05-H1
- Screen: S02
- Build: 5648445  Browser / device: Chromium, 390 px

Langkah
1. Main → Izinkan, tolak izin kamera.
2. Izinkan kamera di browser, lalu tekan "Coba lagi".

Diharapkan: izin diminta ulang, lalu ke layar kalibrasi.
Sebenarnya: `pageerror: Cannot set properties of null (setting 'disabled')`; layar tidak berpindah.
Bukti: tes F05-H1 gagal (timeout menunggu "Tentukan arah depan" + error halaman).
Penyebab: `busy()` mencari tombol "Izinkan", padahal tombol itu sudah diganti "Coba lagi" oleh `actions()`.
Status: diperbaiki di 9dc210f (`busy()` mengunci semua tombol aksi yang ada).

### BUG-002: zoom diblokir (`user-scalable=no`)

- Severity: S3
- Flow / case: F01 / F01-H1 (dan semua layar)
- Screen: semua
- Build: 5648445

Langkah
1. Buka game di HP, coba cubit untuk memperbesar teks menu.

Diharapkan: menu bisa diperbesar (WCAG 1.4.4).
Sebenarnya: viewport memblokir zoom; axe `meta-viewport` (moderate) di setiap layar.
Status: diperbaiki di 9dc210f. `user-scalable=no` dihapus; gestur browser hanya dimatikan saat
bermain (`body[data-state=playing] { touch-action: none }`), supaya arena tetap tidak ikut zoom.

### BUG-003: nama tombol senjata tidak memuat angka yang terlihat

- Severity: S3
- Flow / case: F03 / F03-H1, F01-H1
- Screen: S05
- Build: 5648445

Langkah
1. Mulai bermain, periksa tombol senjata dengan pembaca layar / axe.

Diharapkan: nama aksesibel memuat teks yang terlihat ("1", "2", "3"), supaya kontrol suara
("ketuk 2") berfungsi (WCAG 2.5.3).
Sebenarnya: nama hanya "Pistol, amunisi 12 dari 12"; axe `label-content-name-mismatch` (serious).
Status: diperbaiki di 9dc210f, nama sekarang "1 Pistol, amunisi 12 dari 12".

### BUG-004: "Satu ronde lagi" butuh 2 ketukan dan meminta kalibrasi ulang

- Severity: S3
- Flow / case: F04 / F04-H2
- Screen: S09 → S03
- Build: 5648445

Langkah
1. Kalah, tekan "Satu ronde lagi".

Diharapkan (recon F04): 1 ketukan langsung bermain, arah depan dipertahankan.
Sebenarnya: kembali ke layar kalibrasi; perlu "Mulai" lagi (2 ketukan).
Status: diperbaiki di 9dc210f (`startRun(false)`). Kalibrasi ulang tetap ada di menu Jeda.

### BUG-005: banner "Boss tumbang" tertimpa "Gelombang 5 bersih"

- Severity: S3
- Flow / case: F02 / F02-E4
- Screen: S06
- Build: 5648445

Langkah
1. Capai gelombang 5, kalahkan boss sebagai musuh terakhir (kasus paling umum).

Diharapkan: momen mengalahkan boss terlihat.
Sebenarnya: banner langsung diganti "Gelombang 5 bersih" pada frame yang sama; "Boss tumbang" tidak pernah terbaca.
Bukti: F02-E4 gagal 3/3 menunggu teks "Boss tumbang", padahal log status menunjukkan boss mati sekitar detik ke-30.
Status: diperbaiki di 9dc210f. Gelombang boss yang bersih memakai judul "Boss tumbang" dengan rincian hadiah
("· perisai penuh").

## Bukan bug produk (diperbaiki di tes)

- Helper `startRun` tidak menekan "Lanjut" di jalur tanpa sensor.
- Cek label "mengisi ulang" (hanya 1 detik) rapuh saat CPU sibuk; diganti cek status senjata.
- axe memindai saat animasi fade masih berjalan sehingga kontras terbaca rendah; helper sekarang menunggu animasi selesai.

## Perlu dicek (belum terbukti)

- Bot pembidik dengan roket kesulitan mengenai drone ringan yang lincah di gelombang 6. Mungkin wajar
  (roket memang bukan untuk drone ringan), mungkin terlalu sulit; perlu pemain manusia.
- Lebar pandang kamera default 65° pada HP sungguhan (fitur wajib yang tersisa).
- `window.__app` terbuka di build produksi (dipakai tes dan debug). Bukan celah keamanan (tidak ada
  data atau server), tapi memudahkan curang skor lokal. Pertimbangkan menyembunyikannya di build rilis.
