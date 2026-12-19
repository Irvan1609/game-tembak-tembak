# Landing page KITAR

Dibangun di `tentang/index.html` (URL `/tentang/`), gaya di `src/site/site.css`, hanya token.
Halaman privasi di `privasi/index.html` (`/privasi/`), wajib untuk listing Play karena ada izin kamera.
Tangkapan layar: `replica/launch/tentang-390.png`, `tentang-1440.png`, `privasi-*.png`.

Sudut pandang (dari `replica/brand.md`; belum ada `fixes.md`): **game tembak AR yang jalan langsung
di browser HP, untuk main sendiri, tanpa akun, dan kamera tidak pernah meninggalkan HP.**

## Bagian per bagian

1. **Hero.** "Ruanganmu jadi arena. Drone datang dari segala arah." Di bawahnya: buka di browser,
   izinkan kamera, putar badan; tanpa instal, akun, atau iklan. Satu tombol: *Main sekarang* → `/`.
   Gambar: tangkapan layar asli dari game (mode tanpa kamera), dengan keterangan jujur bahwa di HP
   latarnya adalah ruanganmu.
2. **Masalah.** "Instal dulu, daftar dulu" dan "Butuh teman untuk mulai".
   ⚠ Ini **hipotesis** tentang kategori, bukan hasil riset ulasan. Ditulis umum, tidak menyebut game
   lain dan tidak mengutip siapa pun. Ganti dengan dua keluhan teratas setelah `/replica-entrepreneur`.
3. **Cara main.** Tiga langkah: buka dan izinkan → tentukan arah depan → putar badan dan tembak.
4. **Fitur.** Dimulai dari pembeda (browser, kamera tetap di HP, tanpa akun/iklan), baru kemudian fitur
   paritas (tiga senjata, boss, mode tanpa sensor). Dua tangkapan layar tambahan.
5. **Harga.** Gratis (Rp0) dan Paket Pendukung (ditulis "Belum tersedia"). Lihat `pricing.md`.
6. **Tanya jawab.** Gratis?, HP apa?, kamera direkam?, kenapa berdiri di tempat?, laptop?, umur?,
   main bersama?
7. **Ajakan akhir.** "Drone sudah menunggu di belakangmu." + *Main sekarang*.

Bukti sosial: **tidak ada**, sengaja. Tidak ada testimoni, jumlah pengguna, rating, atau logo media.
Tambahkan hanya dari pemain beta sungguhan dengan izin mereka.

## Pengecekan

- 390 px dan 1440 px: tanpa scroll horizontal, 0 error konsol.
- Keyboard: Tab pertama ke "Lewati ke isi"; tanya jawab memakai `<details>` (bisa dibuka dengan Enter).
- Semua gambar punya teks alt; tautan dan tombol punya fokus yang terlihat.
- Kontras: halaman hanya memakai pasangan yang sudah ada di `tokens.json`; `contrast.py` lolos dengan 0 gagal.

## Yang perlu diganti sebelum terbit

- Tangkapan layar hero sebaiknya diganti foto layar dari HP sungguhan dengan kamera aktif di ruangan.
- Email kontak di halaman privasi (`[email kontak: isi sebelum terbit]`).
- Bagian "Masalah" setelah riset ulasan.
