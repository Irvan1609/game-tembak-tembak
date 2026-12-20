# Paritas: KITAR vs game aslinya (solo + bareng teman)

Tanggal: 2026-12-19  Build: cabang `claude/gifted-darwin-jkjd7s` (paket paritas besar)  Alat: `parity.py` (bobot must 3, should 2, could 1; partial = ½)

## Ringkasan

| ukuran | nilai |
| --- | --- |
| **Skor keseluruhan** | **95,7 / 100** (hanya skor fitur; skor tata letak tidak dihitung, lihat di bawah) |
| Fitur | 95,7, dari 53 fitur yang dihitung (sebelumnya 90,8 dari 43) |
| Fitur wajib | 24 dari 25 |
| Tata letak | **tidak diukur**: belum ada tangkapan layar game asli yang sebanding |
| Bug terbuka | S1: 0, S2: 0 |
| Tes | e2e 54/54 (2 proyek: HP + laptop), unit 84/84, ketujuh boss dimainkan bot sampai tumbang tanpa error |

**Putusan: belum siap rilis**, alasannya sama seperti sebelumnya: satu fitur wajib (FOV kamera 3D vs
video) belum diverifikasi di HP sungguhan. Semua yang lain di atas 80.

Paket ini menyamakan **fitur dan cara main**, bukan tampilan: semua nama (senjata, boss, power-up,
mata uang), gambar, suara dan kode dibuat sendiri. Nama dan aset milik game aslinya tidak dipakai.

## Yang ditambahkan di paket ini

| area | game asli (sumber publik) | KITAR sekarang |
| --- | --- | --- |
| Senjata | 23 senjata, 6 kelas, bawa utama + cadangan | 12 senjata, 7 kelas (pistol, SMG, senapan burst, runduk zoom 3x, shotgun 8 butir, senapan mesin, roket), 4 kelangkaan, bawa 2 + granat |
| Granat | ledak, kilat (layar memutih termasuk pelempar), asap; 3 per main | sama, dengan nama dan efek buatan sendiri; di bareng teman efeknya tampil di semua HP |
| Drone solo | 5 jenis drone, berpasangan dari gelombang 2 | 5 jenis buatan sendiri (ringan, penembak, lapis baja, penyeruduk, penyergap dari belakang), berpasangan dari gelombang 2 |
| Boss | 11 boss, masing-masing sekali per run, acak, lalu Overcharge | 7 boss buatan sendiri, masing-masing sekali per run, acak, lalu Overcharge |
| Power-up | pilih 1 setelah boss, level I–III | pilih 1 dari 3 setelah boss, 7 power-up level I–III (termasuk drone pembantu) |
| Ekonomi | mata uang + supply drop gratis dari bermain | kredit + peti suplai dari bermain (maks 10/hari), **tidak dijual**, peluang tertulis |
| Kosmetik & pangkat | tracer, finish, kartu; pangkat dari kemenangan | warna jejak peluru dan bidikan; pangkat Rekrut → Neon dari kemenangan bareng teman |
| Latihan | ada | ada: tidak bisa kalah, tanpa skor |
| Bareng teman | Bebas & Tim, satu nyawa, aturan senjata host, kartu tag, podium | Bebas 2–6 & Dua tim, Kejar tag / Satu nyawa, Senjata masing-masing / setara, kartu "Ditumbangkan oleh", podium tiga besar, hadiah kredit + peti |
| Keamanan | haptik mati, sembunyikan kilat terang | getar mati (sudah ada) + "Kurangi kilat terang" |

## Per area (terlemah dulu)

| area | skor | fitur |
| --- | --- | --- |
| audio | 78,6 | 4 |
| ar | 87,5 | 4 |
| onboarding | 87,5 | 3 |
| multiplayer | 87,5 | 4 |
| weapons | 97,5 | 9 |
| hud | 100 | 8 |
| solo | 100 | 14 |
| settings | 100 | 2 |
| progression | 100 | 3 |

## Yang kurang, urut pembangunan

- [must] ar: FOV kamera 3D vs video. **partial**: belum diverifikasi di HP.
- [should] audio: efek suara drone/boss. **partial**: belum ada dengung drone.
- [should] onboarding: tutorial singkat. **partial**: hanya instruksi di S03 dan banner gelombang 1.
- [could] multiplayer: deteksi skuad terdekat. **partial**: cukup bacakan kode room.
- [could] weapons: jumlah senjata. **partial**: 12, bukan 23; tanpa gunsmith.
- [could] audio: suara terarah 360°. **partial**: hanya stereo kiri-kanan.

Sengaja ditinggalkan (tidak dihitung): deteksi pemain dengan sensor kedalaman milik aslinya, gunsmith,
battle pass, pembelian dalam aplikasi, akun & papan peringkat online, nama dan aset asli.

## Tata letak: kenapa tidak ada skornya

`imgdiff.py` butuh tangkapan layar game asli dan klon di **viewport dan keadaan yang sama**.
`replica/screens/` kosong: recon hanya memakai teks halaman publik. Tangkapan layar toko aplikasi game
aslinya adalah gambar pemasaran (bingkai HP, teks besar, pose bermain), jadi membandingkannya dengan
layar klon hanya menghasilkan angka yang menyesatkan. Karena itu tidak dipakai.

Cara mengisinya kalau mau:
1. Pasang game aslinya di HP-mu sendiri, ambil tangkapan layar S01, S05, S06, S08, S09 (tanpa membuka file aplikasinya).
2. Simpan sebagai `replica/screens/S05.png` dst. Folder ini **di-gitignore**: repo ini publik, dan
   tangkapan layar itu milik pembuat game aslinya.
3. Ambil layar klon di ukuran yang sama, lalu:
   `python3 .claude/skills/replica-diff/imgdiff.py replica/screens/S05.png replica/clone-screens/S05-smg.png --out replica/diffs/S05.png`

Ingat: yang diukur hanya struktur (crosshair di tengah, tembak kanan bawah, vital kiri atas), bukan
warna. Tata letak yang mirip itu wajar untuk genre FPS; tampilan persisnya justru harus berbeda.

## Perbedaan perilaku

Sumber game asli: halaman publik yang dibaca saat recon (situs, panduan Solo, cara bermain).

| alur | game asli | KITAR | tindakan |
| --- | --- | --- | --- |
| Mulai pertama kali | unduh aplikasi native dari toko, lalu izin | buka tautan; 3 ketukan (Main, Izinkan, Mulai) + dialog izin browser | **pertahankan**: inilah pembedanya |
| Usia | khusus dewasa 18+ | target 13+ (robot, tanpa darah); rating resmi menyusul | pertahankan, isi kuesioner IARC |
| Akun & skor | papan peringkat online | skor lokal, tanpa akun | pertahankan untuk sekarang; papan peringkat opsional nanti butuh backend |
| Kelas senjata | 6 kelas, utama + cadangan | 7 kelas, 12 senjata, utama + cadangan + granat | selesai |
| Boss | 11 boss, masing-masing sekali per run (gelombang 5–50) | 7 boss, masing-masing sekali per run (gelombang 5–35), acak, lalu Overcharge | selesai |
| Hadiah boss | pilih power-up (level I–III) | +40 darah + perisai penuh, lalu pilih 1 dari 3 power-up | selesai |
| Setelah semua boss | gelombang Overcharge yang lebih berat | gelombang Overcharge, tingkat naik tiap 5 gelombang | selesai |
| Perisai | tidak disebut | perisai yang pulih sendiri | pertahankan (tambahan sendiri) |
| Tanpa kamera / tanpa sensor | tidak disebut | latar gelap / seret layar / mouse di laptop | pertahankan (tambahan sendiri) |
| Kompas | dipakai (kebijakan privasi) | tidak; arah relatif dari kalibrasi | pertahankan (tidak perlu izin lokasi) |
| Main lagi | tidak disebut | 1 ketukan, arah depan dipertahankan | pertahankan |
| Jeda otomatis saat pindah aplikasi | tidak disebut | ya (diuji F02-E2) | pertahankan |

## Lima hal berikutnya

1. **Verifikasi FOV di HP sungguhan** (fitur wajib terakhir), sekaligus main 2–6 orang dengan mode Tim
   dan Satu nyawa di HP nyata.
2. **Seimbangkan angka** (damage antar pemain, harga senjata, kredit per main) setelah playtest manusia.
3. **Audio**: dengung drone yang makin keras saat mendekat, suara khas tiap boss (area terlemah, 78,6).
4. **Tutorial interaktif 20 detik** di run pertama.
5. **Lebih banyak isi**: senjata dan boss tambahan di kelas yang sudah ada.
