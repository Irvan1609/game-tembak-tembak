# Peta recon: Light Wars AR → game tembak AR berbasis web

Aplikasi asli: Light Wars AR (Sunbird Creative Labs LLC). Aplikasi native iOS 18+/iPadOS 18+ dan Android.
Platform klon (usulan): **web mobile** (browser HP: Chrome Android, Safari iOS) lewat HTTPS, tanpa instal.
Cakupan: **hanya mode Solo**: kamera belakang sebagai arena, bidik dengan sensor gerak 360°,
gelombang drone + boss, 3 kelas senjata (Pistol, SMG, Peluncur Roket), HUD bidikan, efek suara tembakan.
Untuk: proyek `game-tembak-tembak`, game tembak AR pemain tunggal dengan nama dan identitas sendiri.
Tanggal: 2026-12-19

> **Aturan clean-room.** Yang dibangun ulang hanya *mekanik dan pola UX* (genrenya).
> Klon tidak memakai nama "Light Wars", nama senjata (Viper, Hornet, Havoc…), nama drone
> (Scout, Striker…), nama boss (Warden, Hydra…), nama power-up (PATCH, SHOCK…), mata uang
> (L-Bucks), battle pass (Shaka Pass), model 3D, grafis, suara, teks, ataupun tabel gelombangnya.
> Semua itu dibuat baru. Kode, file aplikasi, dan protokol jaringannya tidak pernah dibuka.

## Sumber

Semua dibaca sebagai halaman publik, tanpa login, tanpa scraping, tanpa membuka bundle JS.

| # | sumber | URL | catatan |
| --- | --- | --- | --- |
| 1 | situs pemasaran / beranda | https://lightwarsar.com/ | mode, kelas senjata, ringkasan Solo, FAQ platform |
| 2 | cara bermain | https://lightwarsar.com/how-to-play/ | kontrol AIM/FIRE, izin kamera & gerak, "putar kiri-kanan, jangan berjalan" |
| 3 | panduan mode Solo | https://lightwarsar.com/play/light-wars-ar-solo-mode/ | 5 jenis drone, 11 boss, boss sekali per run antara gelombang 5–50, power-up dari inti boss, gelombang "Overcharge" |
| 4 | Syarat Layanan | https://lightwarsar.com/terms-of-service/ | Bagian 4 & 9: larangan menyalin, karya turunan, rekayasa balik |
| 5 | Kebijakan Privasi | https://lightwarsar.com/privacy-policy/ | sensor: kamera, gerak, kompas, sensor kedalaman (bila ada) |
| 6 | App Store | https://apps.apple.com/us/app/light-wars-ar-laser-tag-party/id6508168951 | belum dibaca: tangkapan layar ada di sini |
| 7 | Google Play | https://play.google.com/store/apps/details?id=com.lasertag.lightwars | belum dibaca |
| 8 | YouTube | https://www.youtube.com/@lightwarsar | belum ditonton: sumber terbaik untuk alur klik |

Belum dibaca: `/play/light-wars-ar-guns/`, `/help/`, panduan PC. **Tidak disebut di halaman yang
dibaca:** detail suara, kata "gyroscope", angka damage/laju tembak, jumlah drone per
gelombang, darah, skor, timer, amunisi. Semua angka itu dirancang sendiri di klon, tidak ditebak dari game aslinya.

### Syarat layanan

Syarat Layanan (Bagian 4) melarang menyalin layanan, membuat karya turunan, merekayasa balik
("reverse engineer, decompile, disassemble, decrypt"), mengambil aset/model/file dari aplikasi,
dan memakai materi yang diperoleh dengan melanggar syarat "to build or improve any other product or service".
Tidak ada larangan umum untuk membuat game lain di genre yang sama. Recon ini hanya membaca
halaman publik dan tidak memakai akun, jadi syarat itu tidak dilanggar. Namun hindari kemiripan nama, tampilan, dan
konten. Ini bukan nasihat hukum.

## Loop inti

Berdiri di tempat, memutar badan 360° dengan HP sebagai senjata, menembak gelombang drone yang
melayang di ruangan nyata (terlihat lewat kamera belakang), bertahan selama mungkin sambil
mengalahkan boss dan memilih power-up.

## Mekanik yang teramati (dari sumber)

| mekanik | bukti | keyakinan |
| --- | --- | --- |
| HP adalah senjata; membidik = menggerakkan HP | how-to-play | tinggi |
| Kamera + sensor gerak menggerakkan tampilan AR dan bidikan | how-to-play FAQ | tinggi |
| Pemain berputar kiri-kanan, tidak berjalan | how-to-play, ToS §5 | tinggi |
| Tombol layar AIM (pakai bidikan/zoom) dan FIRE | beranda, how-to-play | tinggi |
| Solo: hanya drone, beberapa jenis dengan perilaku berbeda | panduan Solo | tinggi |
| Boss muncul setiap beberapa gelombang | beranda, panduan Solo | tinggi |
| Kalahkan boss → jatuh "inti" → pilih/dapat power-up yang bisa naik level (I–III) | panduan Solo | tinggi |
| Setelah semua boss habis, gelombang tanpa akhir yang lebih berat | panduan Solo ("Overcharge") | tinggi |
| Tembakan ke "mata" drone memberi damage berlipat | panduan Solo (power-up EYE) | sedang |
| Kelas senjata: Pistol, SMG, Rifle, Shotgun, Heavy (roket) | beranda | tinggi |
| Run terbaik masuk papan peringkat | panduan Solo | tinggi |
| Kompas dipakai | privacy §2.2 | sedang |

## Layar

| ID | layar | cara mencapai | fungsi | komponen utama | state |
| --- | --- | --- | --- | --- | --- |
| S01 | Beranda / judul | buka URL | masuk game, lihat skor terbaik | logo (baru), tombol MAIN, skor terbaik, tombol pengaturan | pertama kali (tanpa skor), ada skor, browser tidak didukung |
| S02 | Izin kamera & gerak | tap MAIN pertama kali | minta akses kamera belakang + sensor orientasi | penjelasan singkat, tombol IZINKAN | menunggu, diizinkan, **ditolak kamera**, **ditolak gerak**, tidak ada giroskop (desktop), bukan HTTPS |
| S03 | Kalibrasi arah | setelah izin | tetapkan "depan" (yaw 0) dan cek sensor | animasi "pegang HP tegak, putar perlahan", tombol MULAI | sensor diam/tidak mengirim data, orientasi landscape vs portrait |
| S04 | Pilih senjata awal | sebelum run (opsional) | pilih Pistol/SMG/Roket | 3 kartu senjata dengan stat | default terpilih |
| S05 | Arena Solo (HUD) | MULAI | layar permainan utama | video kamera, layer 3D drone, crosshair, FIRE, AIM, ganti senjata, amunisi/reload, bar darah, nomor gelombang, skor, indikator musuh di luar layar | antar-gelombang, gelombang aktif, reload, kena damage, darah kritis, sensor hilang, tab disembunyikan (jeda) |
| S06 | Peringatan / gelombang boss | gelombang boss tiba | perkenalan boss | banner boss, bar darah boss | boss aktif, boss kalah |
| S07 | Pilih power-up | boss kalah, inti diambil | pilih 1 dari beberapa power-up | 2–3 kartu power-up dengan level | pilihan baru, upgrade level |
| S08 | Jeda | tombol jeda / tab disembunyikan | berhenti sementara | LANJUT, KALIBRASI ULANG, KELUAR, volume | — |
| S09 | Game over / hasil | darah habis | ringkasan run | gelombang tercapai, skor, kill, akurasi, rekor baru, MAIN LAGI, BERANDA | rekor baru, bukan rekor |
| S10 | Pengaturan | dari S01/S08 | sesuaikan | volume SFX, sensitivitas/offset bidik, getar on/off, tangan kiri/kanan | — |
| S11 | Skor terbaik (lokal) | dari S01 | 10 run terbaik di perangkat | tabel | kosong, terisi |

Layar game over, jeda, dan pengaturan audio **tidak dijelaskan** oleh sumber. Semuanya berstatus tebakan yang wajar untuk genre ini.

## Alur

```
F01 Pemain baru mulai main
    S01 -> S02 -> S03 -> S05
    klik jalur mulus: 3 (MAIN, IZINKAN, MULAI) + dialog izin browser (1–2)
    edge: kamera ditolak (tawarkan mode tanpa kamera: latar gelap), gerak ditolak
          (iOS wajib DeviceOrientationEvent.requestPermission() dari tap), desktop tanpa sensor
          (fallback mouse/drag), dibuka lewat http (kamera tidak jalan), browser in-app (Instagram/TikTok)
```

```
F02 Satu run Solo
    S05 (gelombang 1..n) -> S06 (boss tiap ~5 gelombang) -> S07 (power-up) -> S05 ... -> S09
    edge: drone di belakang pemain (indikator panah wajib), pemain diam terlalu lama,
          sensor drift (tombol kalibrasi ulang), HP diputar ke landscape, telepon masuk/tab pindah (jeda otomatis)
```

```
F03 Ganti senjata saat bermain
    S05: tap ikon senjata / geser -> senjata aktif berganti
    klik: 1
    edge: ganti saat reload (batalkan reload), roket sedang terbang
```

```
F04 Main lagi setelah kalah
    S09 -> MAIN LAGI -> S05
    klik: 1 (izin sudah ada, kalibrasi dipertahankan)
```

```
F05 Pulihkan izin yang ditolak
    S02 (ditolak) -> instruksi per browser -> muat ulang -> S02
    edge: izin diblokir permanen
```

## Komponen

| komponen | varian | state | dipakai di |
| --- | --- | --- | --- |
| Tombol | utama, sekunder, ikon | default, tekan, nonaktif | semua |
| Crosshair | per senjata (titik, lingkaran sebar SMG, kotak roket) | normal, di atas musuh, hit marker, AIM/zoom | S05 |
| Tombol FIRE | tahan (SMG), tap (Pistol/Roket) | siap, menembak, reload, cooldown | S05 |
| Tombol AIM | toggle | mati, aktif (zoom + sebar mengecil) | S05 |
| Pemilih senjata | 3 slot | aktif, tersedia, reload | S04, S05 |
| Penghitung amunisi | magasin / cadangan | normal, rendah, reload | S05 |
| Bar darah | pemain, boss | penuh, rendah, kritis (berkedip) | S05, S06 |
| Indikator gelombang | angka + progres musuh tersisa | antar-gelombang (hitung mundur), aktif | S05 |
| Panah musuh di luar layar | tepi layar | dekat, jauh, sedang menembak | S05 |
| Kilat damage | merah di tepi layar | — | S05 |
| Kartu power-up | baru, naik level | pilih, terpilih | S07 |
| Banner | gelombang, boss, rekor baru | masuk, keluar | S05, S06, S09 |
| Modal izin | kamera, gerak | menunggu, ditolak | S02 |
| Panel statistik | hasil run | rekor/bukan | S09 |

## Model data (perkiraan)

Tidak ada server. Semua lokal (localStorage). Semua stat **dirancang sendiri**. Situs tidak mempublikasikan angka.

```
Weapon      id, kelas (pistol|smg|rocket), damage, fireRate, mode (semi|auto|proyektil),
            magazine, reloadMs, spread, aimSpread, projectileSpeed?, splashRadius?, sfx
            bukti: beranda (kelas senjata), user prompt (3 kelas). keyakinan: tinggi (kelas), tebakan (angka)

EnemyType   id, hp, speed, perilaku (melayang|menyerbu|menembak|berperisai|memburu),
            damageKePemain, weakPointMultiplier, skor
            bukti: panduan Solo (5 jenis drone, tembakan mata). keyakinan: sedang (perilaku), tebakan (angka)

Boss        id, hp, pola serangan, gelombangMuncul
            bukti: panduan Solo. keyakinan: sedang

Enemy       id, typeId, posisi (yaw, pitch, jarak) di sekitar pemain, hp, state
            keyakinan: tebakan (desain teknis)

Wave        nomor, daftar spawn [typeId, jumlah, jeda], isBoss, bossId?
            bukti: "boss setiap beberapa gelombang". keyakinan: sedang

PowerUp     id, level (1–3), efek
            bukti: panduan Solo (inti boss -> power-up, level I–III). keyakinan: tinggi (mekanik)

Run         mulai, gelombang, skor, kills, tembakan, kena, powerUps[], senjataTerakhir
            keyakinan: tebakan

BestScore   skor, gelombang, tanggal   (localStorage, maks 10)
            bukti: papan peringkat Solo. keyakinan: sedang (versi lokal)

Settings    volume, sensitivitas, yawOffset, getar, tangan
```

Relasi: Run 1-n Wave, Wave 1-n Enemy, Enemy n-1 EnemyType, Run n-n PowerUp, Player 1-3 Weapon.

### Catatan teknis untuk replica-architect

- **"AR" di web = kamera sebagai latar + dunia 3D yang diputar oleh orientasi HP.** Drone ditaruh pada
  bola koordinat (yaw/pitch/jarak) di sekitar pemain, tanpa pelacakan ruang sungguhan. Cocok dengan aturan
  "putar, jangan berjalan" dari game aslinya. WebXR immersive-ar hanya ada di Chrome Android, jadi jadikan opsional.
- `getUserMedia({ video: { facingMode: 'environment' } })` untuk kamera belakang. Butuh HTTPS.
- `deviceorientation` (alpha/beta/gamma) → quaternion kamera. Di iOS wajib `requestPermission()` dari gestur tap.
  `deviceorientationabsolute` / `webkitCompassHeading` untuk arah kompas.
- FOV kamera 3D harus kira-kira sama dengan FOV kamera HP supaya drone "menempel" di ruangan.
- Suara: Web Audio API, dibuka dengan gestur pertama, efek dibuat sendiri (sintesis atau aset berlisensi bebas).

## Matriks fitur

Lihat `features.csv`. Must: 25, should: 12, could: 6, skip: 12 (3 fitur tambahan klon tidak dihitung paritas).

## Di luar cakupan (tidak bisa atau tidak boleh diklon)

- **Identitas dan konten asli:** nama game, logo, nama dan desain senjata, drone, boss, power-up,
  musik, efek suara, teks, model 3D, tabel gelombang. Semua dibuat baru.
- **Multiplayer tatap muka** (Free For All, Teams, kode room 4 huruf, deteksi skuad terdekat, Tag Card):
  di luar slice yang dipilih. Butuh server realtime + deteksi pemain lain.
- **Hit detection terhadap manusia sungguhan / sensor kedalaman:** sistem milik mereka (disebut rahasia dagang di ToS §9).
- **Ekonomi:** mata uang dalam game, battle pass musiman, supply drop, Gunsmith parts, 23 senjata
  dengan tingkat kelangkaan, pembelian dalam aplikasi, iklan berhadiah.
- **Akun, papan peringkat online, notifikasi push.**

## Ukuran

Layar 11, alur 5, entitas 9. Bagian tersulit:
1. **Orientasi sensor → kamera 3D yang stabil** di iOS dan Android (urutan sumbu, landscape vs portrait,
   drift, gimbal lock), plus FOV yang cocok dengan video kamera.
2. **Izin dan kompatibilitas browser:** HTTPS, izin gerak iOS, browser in-app, desktop tanpa sensor.
3. **Performa dan baterai:** video kamera + render 3D + efek di HP kelas menengah pada 60 fps.

Ukuran: **M** (beberapa minggu untuk satu orang). Versi minimum (1 jenis drone, 1 boss, 3 senjata,
tanpa power-up) bisa dibuat dalam ukuran **S** (akhir pekan). Hasilnya tidak akan identik dengan game asli. Game asli
adalah aplikasi native dengan sensor kedalaman.
