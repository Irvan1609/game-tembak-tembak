# Rencana peluncuran KITAR

Tanggal: 2026-12-19. Catatan: belum ada riset komunitas pengguna yang tidak puas
(`/replica-entrepreneur` belum dijalankan), jadi daftar tempat di bawah adalah tempat umum untuk
kategori ini, bukan hasil riset. Jalankan riset itu sebelum memasang posting yang mengandalkan
"apa yang dibenci orang".

## 0. Sebelum siapa pun melihatnya (minggu 1)

- [ ] **Uji di HP sungguhan**, minimal 5 HP Android berbeda (merek, kelas harga) + 1 iPhone di Safari:
  arah sensor, lebar pandang kamera default, panas/baterai setelah 10 menit, suara, getar, dialog izin
  di APK. Ini belum pernah dilakukan (lihat `replica/build-log.md`).
- [ ] Ganti tangkapan layar toko dan hero dengan foto layar dari HP dengan kamera aktif.
- [ ] Isi email kontak di `/privasi/`.
- [ ] Daftarkan domain (`kitargame.com` tampak tersedia pada 2026-12-19) supaya id paket
  `com.kitargame.app` benar-benar milikmu.
- [ ] Penelusuran merek resmi untuk "KITAR" (lihat `replica/brand.md`).
- [ ] Hosting web + HTTPS (`/replica-deploy`): `/` game, `/tentang/` landing, `/privasi/` kebijakan.

## 1. Daftar tunggu dan beta

- Web tidak perlu daftar tunggu: tautannya langsung bisa dimainkan. Bagikan ke 20–30 orang dulu.
- **Google Play mewajibkan uji tertutup** untuk akun developer pribadi yang dibuat setelah
  13 November 2023: minimal **12 penguji yang terus ikut selama 14 hari** sebelum bisa minta akses
  produksi ([bantuan Play Console](https://support.google.com/googleplay/android-developer/answer/14151465)).
  Kumpulkan 15–20 penguji (biar ada cadangan) lewat Google Group, mulai segera karena ini jalur
  terpanjang. Akun organisasi mungkin tidak kena aturan ini; cek di Play Console.
- Tag `v0.1.0` di GitHub → workflow membangun AAB → unggah ke jalur *Closed testing*.

## 2. Pengukuran (tanpa melanggar janji privasi)

Halaman privasi menjanjikan "tanpa analitik, tanpa pelacak". Jadi:
- Di game: **tidak ada** analitik. Kumpulkan masukan dengan bertanya langsung (lihat bagian 5).
- Di landing (`/tentang/`) boleh hitungan kunjungan tanpa cookie dan tanpa data pribadi
  (misalnya analitik bawaan host yang tidak menyimpan IP). **Kalau dipasang, perbarui halaman privasi dulu.**
- Error: Play Console sudah memberi laporan crash/ANR aplikasi Android tanpa SDK tambahan. Untuk web,
  sediakan tombol "Laporkan masalah" yang membuka email berisi versi browser, dan isinya dikirim
  hanya kalau pemain menekannya.

## 3. Isian toko (Google Play)

| item | status |
| --- | --- |
| judul, deskripsi singkat & lengkap (id, en) | `listing.json`, `listing.en.json`, lolos `listing.py` |
| ikon 512×512 | `public/icons/icon-512.png` |
| grafis fitur 1024×500 | `store/feature-graphic-1024x500.png` |
| tangkapan layar HP (1080×1920) | `store/01`–`05` (mode tanpa kamera; ganti dengan foto HP sungguhan) |
| URL kebijakan privasi | `/privasi/` setelah dihosting |
| Keamanan data | "Tidak mengumpulkan data" dan "Tidak membagikan data". Kamera dipakai di perangkat saja |
| Iklan | Tidak ada |
| Rating konten (IARC) | isi kuesioner: kekerasan terhadap robot/fiksi, tanpa darah, tanpa interaksi pengguna, tanpa pembelian (untuk sekarang) |
| Target pengguna | 13+ (tidak menyasar anak, supaya tidak masuk kebijakan Keluarga) |
| Catatan peninjau | tidak perlu akun demo. Jelaskan: berdiri, izinkan kamera, tekan Mulai; tanpa giroskop bisa seret layar |
| Pernyataan izin kamera | dipakai sebagai latar AR secara langsung, tidak direkam |

iOS: belum ada aplikasi iOS (Capacitor iOS belum ditambahkan). Pemain iPhone bermain lewat Safari.
`listing.en.json` sudah berisi kolom App Store kalau nanti dibuat.

## 4. Hari peluncuran

Pesan utamanya selalu pembeda, bukan "seperti game X":
**"Game tembak AR yang jalan dari satu tautan di browser HP. Tanpa instal, tanpa akun, kamera tidak keluar dari HP."**

- **Show HN**: "Show HN: Kitar – an AR drone shooter that runs in the mobile browser". Isi postingan
  tentang tekniknya: kamera + giroskop + Three.js di web, tanpa WebXR, dan kenapa begitu.
  Pembaca HN suka "tanpa instal" dan "tanpa pelacak".
- **Product Hunt**: tagline "Turn your room into an arena, right in your phone's browser". Media dari
  tangkapan layar dan klip 20 detik dari HP sungguhan.
- **Reddit** (baca aturan tiap subreddit dulu, posting sebagai pembuat): r/WebGames, r/AndroidGaming,
  r/augmentedreality, r/threejs (sisi teknis), r/indonesia (akhir pekan, gaya santai).
- **Komunitas Indonesia**: grup/Discord pengembang game indie Indonesia, forum game di Kaskus, TikTok
  (klip memutar badan di kamar lalu drone meledak paling cocok untuk format ini).
- Jangan pernah menyebut nama game lain di judul, iklan, atau kata kunci.

## 5. Sepuluh pengguna pertama, satu per satu

1. Pilih 10 orang dengan HP berbeda-beda (bukan semuanya HP mahal).
2. Kirim tautan web, minta mereka main 2 ronde tanpa penjelasan apa pun.
3. Tanyakan lima hal saja:
   - Di detik ke berapa kamu bingung?
   - Apakah drone terasa "diam di tempatnya" saat HP diputar? (cek lebar pandang kamera)
   - Senjata mana yang paling sering dipakai, dan kenapa?
   - Kapan kamu berhenti main, dan kenapa?
   - Mau main lagi besok? Kenapa?
4. Tulis jawabannya di `replica/launch/beta-notes.md` (dengan izin, tanpa nama lengkap).
5. Perbaiki tiga masalah teratas sebelum publikasi lebih luas.
