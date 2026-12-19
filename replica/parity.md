# Paritas: KITAR vs game aslinya (mode Solo)

Tanggal: 2026-12-19  Build: 560d0a9  Alat: `parity.py` (bobot must 3, should 2, could 1; partial = ½)

## Ringkasan

| ukuran | nilai |
| --- | --- |
| **Skor keseluruhan** | **92,0 / 100** (hanya skor fitur; skor tata letak tidak dihitung, lihat di bawah) |
| Fitur | 92,0, dari 40 fitur yang dihitung |
| Fitur wajib | 24 dari 25 |
| Tata letak | **tidak diukur**: belum ada tangkapan layar game asli yang sebanding |
| Bug terbuka | S1: 0, S2: 0 (5 bug ditemukan dan diperbaiki, `replica/bugs.md`) |
| Tes | e2e 35/35, unit 26/26 |

**Putusan: belum siap rilis.** Satu fitur wajib belum selesai: lebar pandang (FOV) kamera 3D yang
cocok dengan video kamera. Rumus dan pengaturannya sudah ada, tetapi nilai default 65° belum pernah
dicek di HP sungguhan, dan hanya HP sungguhan yang bisa membuktikan drone "diam di tempatnya" saat HP
diputar. Setelah itu terverifikasi, skornya ≥80 dan tanpa S1/S2, sehingga KITAR masuk kategori
**siap rilis**. Kategori **lebih baik dari aslinya** butuh perbaikan dari `/replica-entrepreneur`, yang
belum dijalankan.

## Per area (terlemah dulu)

| area | skor | fitur |
| --- | --- | --- |
| audio | 78,6 | 4 |
| ar | 87,5 | 4 |
| onboarding | 87,5 | 3 |
| solo | 90,6 | 13 |
| weapons | 93,3 | 6 |
| hud | 100 | 8 |
| settings | 100 | 1 |
| progression | 100 | 1 |

## Yang kurang, urut pembangunan

- [must] ar: FOV kamera 3D vs video. **partial**: belum diverifikasi di HP.
- [should] audio: efek suara drone/boss. **partial**: belum ada dengung drone.
- [should] onboarding: tutorial singkat. **partial**: hanya instruksi di S03 dan banner gelombang 1.
- [should] solo: beberapa boss dengan pola berbeda. **partial**: 1 desain boss.
- [should] solo: power-up setelah boss (level I–III). **partial**: S07 belum ada; boss memberi +40 darah dan perisai penuh.
- [could] solo: drone pembantu dari power-up. **no**
- [could] weapons: pilih senjata awal (S04). **no**
- [could] audio: suara terarah 360°. **partial**: hanya stereo kiri-kanan.

Sengaja ditinggalkan (tidak dihitung): multiplayer, room/kode, deteksi pemain, 23 senjata & gunsmith,
mata uang, battle pass, supply drop, pembelian, akun & papan peringkat online, aset asli.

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
| Kelas senjata | 5 kelas (termasuk rifle, shotgun) | 3 kelas (pistol, SMG, roket) | pertahankan (sesuai lingkup) |
| Boss | 11 boss, masing-masing sekali per run (gelombang 5–50) | 1 desain boss tiap 5 gelombang, makin kuat | **bangun**: minimal 2 pola boss lagi |
| Hadiah boss | inti → pilih power-up (level I–III) | +40 darah + perisai penuh otomatis | **bangun**: layar S07 pilih 1 dari 3 |
| Setelah semua boss | gelombang tanpa akhir yang lebih berat | gelombang tanpa akhir, boss terus berulang | pertahankan |
| Perisai | tidak disebut | perisai yang pulih sendiri | pertahankan (tambahan sendiri) |
| Tanpa kamera / tanpa sensor | tidak disebut | latar gelap / seret layar / mouse di laptop | pertahankan (tambahan sendiri) |
| Kompas | dipakai (kebijakan privasi) | tidak; arah relatif dari kalibrasi | pertahankan (tidak perlu izin lokasi) |
| Main lagi | tidak disebut | 1 ketukan, arah depan dipertahankan | pertahankan |
| Jeda otomatis saat pindah aplikasi | tidak disebut | ya (diuji F02-E2) | pertahankan |

## Lima hal berikutnya

1. **Verifikasi FOV di HP sungguhan** (fitur wajib terakhir). Butuh HTTPS: pratinjau GitHub Pages,
   `adb reverse` lewat USB, atau APK debug dari Actions. Catat nilai yang pas, jadikan default.
2. **Layar power-up S07** setelah boss: pilih 1 dari 3 (mis. kerusakan, laju tembak, pemulihan perisai), level I–III.
3. **Dua pola boss tambahan** supaya gelombang 10 dan 15 terasa berbeda.
4. **Audio**: dengung drone yang makin keras saat mendekat, suara khas boss (area terlemah, 78,6).
5. **Tutorial interaktif 20 detik** di run pertama: tembak satu drone latihan di depan, lalu satu di belakang.

Setelah itu: `/replica-build` untuk kekurangan di atas, lalu `/replica-entrepreneur` untuk mencari
alasan orang memilih KITAR dibanding aslinya.
