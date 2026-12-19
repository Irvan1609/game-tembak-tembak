# Brand: KITAR

Tanggal: 2026-12-19. Tidak ada `replica/fixes.md` (replica-entrepreneur belum dijalankan), jadi
sudut pandangnya diambil dari recon: **game tembak AR yang jalan langsung di browser HP, tanpa
instal; drone datang dari segala arah, pemain berputar 360° untuk menghalau.**

## 1. Nama

**KITAR** (dibaca *ki-tar*). Dalam bahasa Melayu/Indonesia, *kitar* berarti putaran atau
lingkaran (*berkitar* = berputar mengelilingi, *sekitar* = sekeliling). Nama ini menjelaskan
cara bermainnya: berputar menghadapi apa yang ada di sekelilingmu.

### 20 kandidat

| gaya | kandidat |
| --- | --- |
| deskriptif | Drone Hunt AR, RoomRaid, Ruang Tempur, Putar Tembak |
| gabungan | Spinfire, Pivot Strike, Orbit Gunner, Dronefall |
| karangan | Kitar, Pivora, Gyrex, Vortiga |
| metafora | Ronda, Benteng, Garda, Menara, Turret |
| kata kerja | Halau, Putar, Swivel |

### 5 terakhir

| nama | catatan |
| --- | --- |
| **Kitar** | dipilih: pendek, artinya pas dengan cara bermain, tidak ada game/aplikasi bernama sama di pencarian |
| Halau | **dibuang**: bunyinya dekat dengan *Halo*, merek game tembak yang sangat terkenal (kategori sama, kelas 9) |
| Ronda | dibuang: sudah ramai dipakai game kartu "Ronda" di Play (Ronda Pro, Ronda Arcade, Ronda Blast…) |
| Spinfire | cadangan: tidak ada aplikasi bernama persis sama, tapi dekat dengan "SpinFinity" (game tembak luar angkasa) |
| Pivora | cadangan: dekat dengan "Pivvot" (game refleks) |

Uji kemiripan dengan aslinya: KITAR tidak mirip dari bunyi, bentuk ataupun arti dengan nama
game aslinya; tidak memakai kata "light", "war", "laser" ataupun "tag".

Catatan pengucapan: penutur bahasa Inggris bisa mendengarnya mirip *guitar*. Itu bukan pesaing di
kategori game tembak, tapi perlu diingat untuk pemasaran berbahasa Inggris.

### Pengecekan untuk KITAR

Ini pengecekan penyaringan, **bukan** penelusuran hukum. Sebelum mengeluarkan uang untuk nama ini
(domain, iklan, pendaftaran merek), minta konsultan merek/HKI melakukan penelusuran resmi.

| cek | di mana | hasil |
| --- | --- | --- |
| merek AS | tmsearch.uspto.gov, kelas 9 & 41 | **perlu dicek** |
| merek UE | TMview / EUIPO eSearch | **perlu dicek** |
| merek Indonesia | PDKI (pdki-indonesia.dgip.go.id), kelas 9 & 41 | **perlu dicek** (pasar utama) |
| merek Kanada | ised-isde.canada.ca | **perlu dicek** |
| global | WIPO Global Brand Database | **perlu dicek** |
| domain kitar.com | RDAP Verisign | sudah terdaftar pihak lain (2026-12-19) |
| domain kitar.app | RDAP registry .app | sudah terdaftar pihak lain (2026-12-19) |
| domain kitargame.com | RDAP Verisign | tidak ditemukan = kemungkinan tersedia (2026-12-19) |
| App Store & Play | pencarian web "Kitar game app" | tidak ada game/aplikasi bernama Kitar di hasil (2026-12-19); cek langsung di kedua toko **perlu dicek** |
| GitHub | pencarian repositori `kitar` | ada akun pengguna "kitar" (paket Laravel), tidak ada game (2026-12-19) |
| X, Instagram, TikTok | @kitar, @kitargame | **perlu dicek** |
| web | "Kitar" + game | tidak ada pemakaian di kategori game (2026-12-19); "Kitar Semula" adalah program daur ulang di Malaysia, kategori lain |

**Id paket Android:** `com.kitargame.app`, mengikuti domain `kitargame.com` yang tampaknya masih
tersedia. Id paket tidak bisa diubah setelah aplikasi terbit di Play. Daftarkan domainnya dulu, atau
ganti id paketnya sebelum unggahan pertama.

## 2. Palet

Game aslinya memakai teal `#52c3d4`, navy `#0f1d33`/`#182c4b` dan biru `#2f60ef` (diukur dari
beranda situsnya). Aksen cyan lama kita (`#19e6ff`) dan latar biru-navy ada di keluarga warna yang
sama, jadi keduanya diganti. KITAR memakai **magenta neon di atas gelap keunguan**:

| peran | lama | baru |
| --- | --- | --- |
| accent | `#19e6ff` cyan | `#ff7ad2` magenta neon |
| on-accent | `#00141a` | `#1a0012` |
| bg | `#05070f` navy | `#0a0610` hitam-ungu |
| surface / surface-raised | `#0c1324` / `#152038` | `#160d1f` / `#22162e` |
| border / border-input | `#1d2a44` / `#6a7da3` | `#34233f` / `#8f78a6` |
| text / text-muted | `#eef6ff` / `#a3b3cf` | `#fff4fb` / `#cbb7d6` |
| scrim (+ turunan on-dark/on-light) | `#040814` | `#0b0612` |
| track, enemy-hull, outline | biru-navy | ungu gelap |
| enemy-light (drone ringan) | `#ff3df2` magenta | `#b46bff` ungu (supaya tidak sewarna crosshair) |

Tombol tembak (`fire` `#ff2e63`) tetap: sekeluarga dengan aksen, jadi identitasnya merah muda-magenta.
Kontras: `python3 .claude/skills/replica-design/contrast.py replica/design/tokens.json` lolos
27 pasangan dengan 0 gagal AA. Aksen awal `#ff3dbe` gagal di atas scrim-on-light (3.63:1), jadi
dinaikkan ke `#ff7ad2` (4.89:1).
Warna 3D (`src/render/palette.ts`) sekarang membaca cadangan langsung dari `tokens.json`, jadi tidak
ada hex mentah lagi di kode.

## 3. Logo

Dibuat di `scripts/build-brand.mjs` (satu sumber geometri, warna dari token) dan dirender ke PNG oleh
`scripts/render-brand.cjs`.

- **Ide:** cincin terbuka berpanah = putaran 360°; huruf K di tengah. Semuanya digambar sebagai tabung
  neon (lapisan cahaya magenta + inti hampir putih).
- **Jenis:** simbol + tulisan. Hurufnya digambar sendiri sebagai garis (tidak bergantung font).
- **Beda dari aslinya:** aslinya memakai huruf gemuk putih bergaris tepi gelap dengan kotak biru
  "AR" di atas latar teal. KITAR memakai garis tipis neon magenta di atas gelap: tidak ada bentuk,
  pasangan warna ataupun trik huruf yang sama.

| file | kegunaan |
| --- | --- |
| `brand/kitar-logo.svg`, `kitar-logo-dark.svg/.png` | logo horizontal (transparan / di atas gelap) |
| `brand/kitar-mark.svg` | simbol saja |
| `brand/kitar-app-icon.svg`, `kitar-app-icon-1024.png` | ikon 1024×1024 tanpa transparansi (App Store / Play) |
| `brand/kitar-adaptive-fg.svg` | foreground ikon adaptif Android (zona aman 66dp) |
| `brand/kitar-social.svg`, `public/og.png` | gambar sosial 1200×630 |
| `public/favicon.svg`, `public/icons/*` | favicon (tanpa filter, terbaca di 16px), ikon 192/512, apple-touch-icon |
| `android/app/src/main/res/mipmap-*`, `drawable*/splash.png` | ikon peluncur & splash Android di semua kerapatan |

Ditinjau di 16px: cincin, panah, dan K masih terbaca.

## 4. Suara (voice)

Tiga kata:

- **Lugas**, bukan kasar. Kalimat pendek, kata kerja di depan.
- **Sigap**, bukan panik. Memberi tahu apa yang harus dilakukan sekarang, tanpa tanda seru berlebihan.
- **Seru**, bukan kekanak-kanakan. Boleh berani ("jebol", "tumbang"), tidak memakai bahasa gaul berat.

| lakukan | jangan |
| --- | --- |
| "Putar badan, halau semuanya." | "Yuk mainkan game AR paling seru se-Indonesia!!!" |
| "Kamera tidak aktif" + cara memperbaikinya | "Terjadi kesalahan." |
| "Satu ronde lagi" | "Coba lagi?" |
| "Drone bisa muncul di belakangmu. Terus berputar." | "Hati-hati ya, kak!" |
| Pakai "kamu" | Campur "Anda" dan "kamu" |

### 10 teks yang paling sering terlihat

| tempat | lama | baru |
| --- | --- | --- |
| judul beranda | Tembak Tembak | logo KITAR |
| subjudul beranda | Ruanganmu jadi arena. Putar badan, bidik, tembak drone. | Drone datang dari segala arah. Putar badan, halau semuanya. |
| tombol utama | Main | Main (tetap: sudah lugas) |
| judul izin | Butuh dua izin | Dua izin, lalu langsung main |
| kamera ditolak | Main tanpa kamera | Main tanpa kamera (latar gelap) |
| banner awal | Putar badanmu untuk mencari drone | Drone bisa muncul di belakangmu. Terus berputar. |
| banner gelombang 1 | Tembak drone sebelum mendekat | Tembak sebelum mereka terlalu dekat |
| banner boss | Boss datang / Boss hancur | Boss mendekat / Boss tumbang |
| layar kalah | Kamu tumbang | Pertahananmu jebol |
| tombol ulang | Main lagi | Satu ronde lagi |
| rekor | Rekor baru | Rekor baru! |

Semua teks ditulis sendiri; tidak ada yang meniru kalimat game aslinya.

## 5. Sweep

```bash
python3 .claude/skills/replica-brand/sweep.py . --config replica/brand.json
```

`replica/brand.json` berisi nama/istilah game asli, domainnya, warna situsnya, nama sementara kita
("Tembak Tembak") dan cyan lama. Hasil terakhir: lihat bagian bawah file ini.

Juga dicek dengan mata: favicon, judul halaman, ikon & splash APK, label aplikasi di peluncur
("KITAR"), gambar sosial.

Yang masih memakai nama lama: **nama repositori GitHub** (`game-tembak-tembak`). Mengganti nama
repo dilakukan pemiliknya di Settings → General; tautan lama akan dialihkan otomatis oleh GitHub.
