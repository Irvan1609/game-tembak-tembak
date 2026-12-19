# Rencana tes: KITAR

Build: cabang `claude/gifted-darwin-jkjd7s` (paket paritas)  Tanggal: 2026-12-19  Lingkungan: build produksi + `vite preview` (HTTPS lokal),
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
| F02-E4 | boss | lompat ke gelombang 5, bot | banner "Boss: <nama>", bar darah boss, axe S06, "Boss tumbang" + perisai penuh, pilih power-up (3 kartu, axe S06b), banner level I, gelombang 6 | e2e | lolos |
| F02-E5 | akhir run | kalah | layar hasil, "Rekor baru!", skor tersimpan, axe S09 | e2e | lolos |
| F02-E6 | tepi: lanskap | viewport 844×390 | tombol tembak & senjata tetap di layar, tanpa scroll | e2e | lolos |
| F02-M1 | manual | 10 menit di HP kelas menengah | tidak panas berlebihan, fps stabil | manual | **belum** |
| F02-M2 | manual | telepon masuk saat main (APK) | game terjeda | manual | **belum** |

## F03 Ganti senjata

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| F03-H1 | jalur mulus | ketuk slot 2 lalu slot 1 | `aria-pressed` pindah, senjata aktif berganti; tombol G granat "sisa 3" | e2e | lolos |
| F03-E1 | tepi: keyboard | 2, Q, 1, Spasi, R, G | ganti senjata, isi ulang dimulai, granat berkurang | e2e (desktop) | lolos |
| F03-E2 | tepi: ganti saat isi ulang | tembak, isi ulang pistol, ganti ke SMG | SMG langsung bisa menembak | e2e | lolos |
| F03-E3 | tepi: roket masih terbang | bawa roket, tembak, ganti ke pistol | roket tetap meledak, tanpa error | e2e | lolos |
| F03-E4 | shotgun dan burst | bawa Gada + Trisula, tembak masing-masing sekali | satu tembakan tabur; satu ketukan = 3 peluru | e2e | lolos |

## F04 Main lagi

| kasus | jenis | langkah | yang diharapkan | auto | hasil |
| --- | --- | --- | --- | --- | --- |
| F04-H1 | jalur mulus | kalah → "Satu ronde lagi" | izin tidak ditanya ulang; skor 0, darah 100, senjata utama | e2e | lolos |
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

## P01–P05 Gudang senjata, Loker, Latihan, granat, power-up

Otomatis di `e2e/parity.spec.ts`; aturan murni (harga, peti, batas harian, kredit, boss acak, power-up,
burst, granat) diuji unit di `tests/unit/parity.test.ts`.

| kasus | langkah | hasil yang diharapkan | otomatis |
| --- | --- | --- | --- |
| P01-H1 | beranda → Gudang senjata, kredit 1000 → pilih Slot 2 → Beli Badak → Beli granat asap → Selesai → Main | kredit 300, fokus ke baris kredit, tersimpan, HUD menampilkan "2 Badak Pistol" dan "G Granat asap"; senjata mahal tidak bisa dibeli; axe S12 | ya |
| P02-H1 | Loker dengan 2 peti → Buka peti 2× → pasang jejak peluru | hasil diumumkan (role status), 0 peti, tombol mati, kosmetik tersimpan; axe S13 | ya |
| P03-H1 | Latihan → terkena damage besar → Jeda → Keluar | tidak kalah, layar "Latihan selesai", kredit tidak bertambah | ya |
| P04-H1 | bawa granat kilat, lempar 4× | layar memutih; setelah 3 lemparan "sisa 0" | ya |
| P04-E1 | Pengaturan → Kurangi kilat terang | atribut `data-soft-flash` di halaman | ya |
| P05-E1 | boss tumbang, tekan 2 | power-up kedua yang ditawarkan naik ke level 1 | ya (desktop) |
| P06-M1 | bot melawan ketujuh boss satu per satu (skrip sekali jalan) | semua tumbang, pola khusus terlihat (Bayangan menghilang, Penyeruduk ancang-ancang → menyeruduk), tanpa error | manual (19 Des 2026, lolos) |

## M01–M07 Mode bareng teman (Bebas dan Dua tim)

Otomatis di `e2e/mp.spec.ts`: room lewat BroadcastChannel (`?net=local`, tab-tab dalam satu browser) dan
pendeteksi orang palsu (`window.__fakePeople`). Logika host (damage, perisai, tag, respawn, laju tembak,
akhir pertandingan), pencocokan warna baju, kode room, dan validasi pesan jaringan diuji unit di
`tests/unit/mp.test.ts`.

| kasus | langkah | hasil yang diharapkan | otomatis |
| --- | --- | --- | --- |
| M01-H1 | buat room → teman gabung pakai kode → keduanya siap → mulai → roket 3× | "Budi juara" / "Kamu juara!", podium tiga besar, klasemen, +kredit +1 peti, kemenangan tercatat, kembali ke room, bisa mulai lagi | ya |
| M01-H2 | tembak teman sekali lalu 3 roket | perisai 50→30, kartu "Ditumbangkan oleh Ana · Meteor" + hitung mundur, lalu layar tumbang abu-abu, feed, respawn darah penuh | ya |
| M02-N1 | kode 2 huruf; kode yang tidak ada | "Kode tidak valid"; "Room tidak ditemukan"; tombol aktif lagi | ya |
| M03-E1 | host keluar dari lobby | teman melihat "Host keluar", kembali ke menu | ya |
| M03-E2 | teman keluar lewat menu saat bertanding | pertandingan 2 orang selesai, host melihat hasil | ya |
| M04-E1 | dua pemain pilih warna sama; 7 orang gabung | peringatan baju mirip; orang ke-7 "Room penuh" | ya |
| M05-H1 | isi nama + warna, muat ulang | nama dan warna diingat | ya |
| M05-H2 | scan baju kamera depan (desktop) | warna tersimpan (L, a, b) | ya |
| M07-U1 | unit: berdua, orang tak berbaju / berbaju sangat beda; HP dipinjam untuk menembak pemiliknya | tidak dihitung kena lawan; warna mirip atau kompas lawan menghadap balik tetap kena | ya (unit) |
| M08-U1 | unit: 6 pemain 60 detik, satu tembakan SMG per detik | host < 3,5 KB/detik (terukur 2,2); format ringkas bolak-balik sama | ya (unit) |
| M06-H1 | 3 pemain baju merah semua, kompas palsu: Budi menghadap balik ke Ana, Cici ke samping | label "Budi" di atas bingkai, tembakan mengenai Budi saja, ingatan arah Budi = 0°; saat petunjuk bertentangan muncul "Tidak yakin" dan tidak ada yang kena | ya |
| M07-H1 | 3 pemain, Dua tim + Satu nyawa; Cici pindah tim lalu kembali; Ana menembak Cici (setim) lalu Budi | rekan setim tidak kena; Budi keluar; "Timmu menang!" untuk Ana dan Cici, "Tim Biru menang" untuk Budi; kemenangan hanya untuk tim pemenang; axe lobby tim + hasil | ya |
| M07-H2 | granat ledak ke Budi; Budi melempar granat kilat | Budi darah 95 (perisai habis); layar kedua HP memutih; feed "Budi melempar granat kilat" | ya |
| M07-E1 | host memilih Senjata setara | semua memakai SMG + pistol walau gudang berisi lain | ya |
| M07-U2 | unit: tim, satu nyawa, granat, senjata setara, format pesan | tembak rekan ditolak; tim menang di target; satu nyawa tidak respawn; jatah granat 3; senjata non-dasar ditolak | ya (unit) |
| M-E | gabung saat pertandingan berjalan | ditolak "Pertandingan sedang berjalan" | unit |
| M-E | laporan kena lebih cepat dari laju tembak, ke diri sendiri, ke pemain yang tumbang | ditolak host | unit |
| M-E | tembakan saat hitung mundur / perlindungan spawn | tidak ada damage | unit |

Dicek manual di Chromium (19 Des 2026), bukan bagian suite karena butuh foto orang sungguhan dan internet:

- **Deteksi sungguhan:** foto contoh MediaPipe (orang berdiri) diputar sebagai kamera palsu. Orang terdeteksi
  (skor 0,95), bingkai digambar, tembakan pistol menumbangkan lawan.
- **Warna baju, 3 pemain:** Ana (merah), Budi (hitam), Cici (biru); orang di kamera berbaju hitam → hanya
  Budi yang terkena.
- **PeerJS sungguhan:** room dibuat lewat 0.peerjs.com, klien bergabung lewat WebRTC.
- Ditemukan dan diperbaiki: deteksi pertama memblokir halaman beberapa detik (kompilasi shader) sehingga
  host mengira klien putus → pemanasan model di lobby, jeda deteksi menyesuaikan kecepatan HP, batas
  diam koneksi 20 detik. Bingkai orang yang lebih lebar dari layar tidak terlihat → dijepit ke tepi layar.

## Tidak berlaku

Tidak ada akun, data pengguna lain, server, pembayaran, email, atau zona waktu, jadi kasus
"data pengguna kedua", "sesi kedaluwarsa", "kartu ditolak", dan "zona waktu" tidak berlaku. Jaringan
lambat/offline: mode solo tidak memakai jaringan setelah termuat; mode bareng teman butuh internet
(koneksi putus → "Koneksi terputus", kembali ke menu). Uji muat pertama dengan jaringan lambat
belum dilakukan (masuk daftar manual).

## Daftar manual untuk pemilik (butuh HP sungguhan)

1. Android Chrome via HTTPS: izin kamera + sensor, drone "diam di tempatnya" saat HP diputar
   (kalau tidak, atur "Lebar pandang kamera" dan catat nilai yang pas: ini fitur wajib yang tersisa).
2. iPhone Safari: dialog izin gerak, bidikan, suara setelah ketukan pertama.
3. APK debug: dialog izin kamera, getar saat menembak, tombol Kembali Android menjeda/melanjutkan.
4. Suara: semua efek terdengar, volume di pengaturan berpengaruh.
5. 10 menit main: panas, baterai, fps.
6. Muat pertama di 4G lambat: berapa detik sampai tombol Main muncul.
7. **Bareng teman, 2 HP sungguhan di satu ruangan:** buat room, gabung, mulai. Apakah teman terdeteksi
   di jarak 2–8 m, juga saat menyamping atau sebagian tertutup? Berapa fps saat bertanding?
8. **Kompas:** di lobby, HP mana yang berlabel "kompas"? Saat bertanding, apakah label nama di atas
   bingkai sesuai orangnya? Di iPhone, cek arah kompas saat HP tegak (iOS belum diuji sama sekali).
   Kalau label sering salah, gerakkan HP membentuk angka 8 (kalibrasi magnetometer) lalu coba lagi.
   Rangka besi dan speaker di ruangan bisa membelokkan kompas.
9. **Bareng teman, 3+ HP:** baju beda warna (merah/biru/hitam). Apakah tembakan mengenai orang yang
   benar? Coba juga di ruangan redup dan di luar ruangan (cahaya berbeda dari saat scan).
10. **Jaringan seluler vs Wi-Fi yang sama:** room tetap tersambung? (Wi-Fi kantor/sekolah kadang memblokir WebRTC.)
11. **APK:** kamera depan untuk scan baju bisa dibuka, dan kamera belakang kembali menyala sesudahnya.
12. **Kamera delay:** di HP paling lambat, saat bertanding, apakah gambar kamera tetap mulus? (deteksi sekarang di worker)
