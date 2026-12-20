<p align="center"><img src="brand/kitar-logo-dark.svg" alt="KITAR" width="420"></p>

# KITAR

Game tembak AR untuk HP: kamera belakang jadi arena, putar badan untuk membidik drone di sekelilingmu.
Mode Solo melawan gelombang drone dan tujuh boss, 12 senjata di 7 kelas plus granat, power-up setelah boss,
mode Latihan, Gudang senjata, peti suplai dan kosmetik dari bermain. Mode bareng teman: Bebas atau Dua tim,
Kejar tag atau Satu nyawa, 2–6 HP di tempat yang sama.
Web (Vite + TypeScript + Three.js), dibungkus Capacitor menjadi APK Android.

## Jalankan di browser HP

```bash
npm install
npm run dev
```

Buka alamat `https://<ip-laptop>:5173/game/` (dari alamat yang dicetak Vite) dari HP di Wi-Fi yang sama, lalu terima
peringatan sertifikat (sertifikat lokal). Kamera dan sensor butuh HTTPS.

Tanpa sertifikat: colok HP lewat USB, jalankan `adb reverse tcp:5173 tcp:5173`, lalu buka `http://localhost:5173/game/` di Chrome HP.

Di desktop: seret mouse untuk melihat sekeliling, Spasi = tembak, 1/2 = senjata utama/cadangan, Q = ganti,
G = granat, R = isi ulang, A = bidik, Esc = jeda, 1–3 = pilih power-up.

## Isi game

- **Senjata** (`src/data/balance.ts`): 12 senjata buatan sendiri di 7 kelas (pistol, SMG, senapan burst,
  runduk, shotgun, senapan mesin, roket), 4 kelangkaan. Bawa dua (utama + cadangan) dan satu granat.
- **Granat**: ledak (area), kilat (layar memutih, drone lumpuh), asap (musuh sulit membidik). 3 per main.
- **Solo** (`src/game/`): 5 jenis drone, 7 boss (tiap boss sekali per run, urutan acak, tiap 5 gelombang),
  lalu gelombang Overcharge. Setelah boss: pilih 1 dari 3 power-up, level I–III.
- **Latihan**: tidak bisa kalah, tanpa skor dan kredit; untuk mencoba senjata dan granat.
- **Progres lokal** (`src/game/progress.ts`): kredit dari bermain untuk membeli senjata dan granat di
  **Gudang senjata**; peti suplai dari bermain (maks 10 sehari, tidak dijual) berisi warna jejak peluru
  dan bidikan, dibuka di **Loker**; pangkat dari kemenangan bareng teman. Semua tersimpan di HP saja.
- **Keamanan**: Pengaturan → "Kurangi kilat terang" meredupkan granat kilat dan kilatan tembak.

## APK dari GitHub Actions

Workflow `.github/workflows/build-apk.yml` membangun APK setiap kali ada push atau pull request.
Buka tab **Actions** → run terbaru → unduh artifact **kitar-debug-apk** (berisi file .apk).
Bisa juga dijalankan manual: **Actions → Build APK → Run workflow**.

Untuk rilis, push tag versi:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

Run untuk tag membuat APK dan AAB rilis. Kalau secret tanda tangan sudah diisi, hasilnya ditandatangani dan
dilampirkan ke GitHub Release. Secret-nya (Settings → Secrets and variables → Actions):

| secret | isi |
| --- | --- |
| `KITAR_KEYSTORE_BASE64` | file keystore dalam base64 (`base64 -w0 kitar.jks`) |
| `KITAR_KEYSTORE_PASSWORD` | kata sandi keystore |
| `KITAR_KEY_ALIAS` | alias kunci |
| `KITAR_KEY_PASSWORD` | kata sandi kunci |

Membuat keystore (sekali saja, simpan baik-baik; kehilangan file ini berarti tidak bisa memperbarui aplikasi di Play):

```bash
keytool -genkeypair -v -keystore kitar.jks -alias kitar -keyalg RSA -keysize 2048 -validity 10000
```

## Main bareng teman (Bebas atau Dua tim, 2–6 pemain)

Semua pemain di tempat yang sama, masing-masing pakai HP sendiri, di browser atau APK.

1. Tiap pemain: **Main bareng teman** → isi nama → pilih warna baju (atau **Scan baju** dengan kamera depan).
   Pakai baju yang warnanya jelas beda: warna itulah yang membedakan siapa yang kena tembak.
2. Satu orang **Buat room**, lalu bacakan kode 4 hurufnya. Yang lain masukkan kode → **Gabung**.
3. Tunggu semua "siap" (kamera belakang menyala dan pendeteksi orang termuat, sekali unduh sekitar 18 MB).
   Host memilih aturannya, lalu **Mulai pertandingan**:
   - **Mode**: Bebas (tiap orang sendiri) atau Dua tim (Biru dan Jingga; pemain memilih tim di lobby,
     rekan setim tidak bisa ditembak).
   - **Aturan**: Kejar tag (yang pertama mencapai target tag menang) atau Satu nyawa (yang tumbang keluar,
     pihak terakhir yang bertahan menang; perisai pulih lebih cepat).
   - **Aturan senjata**: masing-masing (senjata dari Gudang senjata) atau setara (semua senjata dasar).
   - Batas waktu, dan target tag untuk Kejar tag.
4. Arahkan crosshair ke teman. Bingkai jadi merah saat terkunci, tekan tembak. Perisai menyerap dulu,
   lalu darah. Yang darahnya habis melihat kartu "Ditumbangkan oleh …", lalu kembali 5 detik kemudian
   dengan perisai penuh (di Satu nyawa: keluar sampai pertandingan selesai). Granat ledak mengenai orang
   di bidikan; granat kilat dan asap tampil di layar semua pemain.
5. Hasil: podium tiga besar, klasemen, dan hadiah kredit + peti suplai.

Cara kerjanya:
- Koneksi lewat PeerJS (WebRTC langsung antar-HP). Server publik PeerJS hanya untuk saling menemukan.
- HP host yang menghitung damage, tag dan respawn.
- Orang dideteksi di HP sendiri (MediaPipe EfficientDet-Lite0, `public/mediapipe/`, lisensi Apache 2.0).
- Siapa yang kena ditebak dari tiga petunjuk (`src/mp/identify.ts`):
  - **warna baju**, dicocokkan di ruang warna CIELAB;
  - **ingatan arah**: arah kompas tempat pemain itu terakhir dikenali oleh HP penembak;
  - **siapa yang menghadap balik**: kompas pemain itu kira-kira berlawanan dengan arah bidikan.
  Kalau ada beberapa orang di layar, tiap orang dicocokkan ke pemain yang berbeda. Saat petunjuknya
  bertentangan, game tidak menebak dan menampilkan "Tidak yakin".
  Main berdua pun warna tetap dicek: orang yang warnanya jelas lain dari baju lawan tidak dihitung
  (kecuali kompas lawan menghadap tepat ke penembak), dan orang yang jelas lebih mirip pemilik HP
  sendiri (mis. HP dipinjam untuk menembak pemiliknya) juga tidak dihitung.
- Deteksi orang jalan di Web Worker dengan frame yang dikecilkan ke lebar 320 px, jadi video kamera dan
  bidikan tidak tersendat walau HP-nya lambat.
- Hemat data: host hanya mengirim yang berubah, dengan nomor pemain pendek (`src/mp/wire.ts`).
  Pertandingan 6 orang sekitar 2,2 KB/detik dari host (dulu sekitar 19 KB/detik), kira-kira 0,7 MB per
  5 menit. Tiap HP lain mengirim sekitar 0,1 KB/detik.
- Kompas: `deviceorientationabsolute` di Android Chrome, `webkitCompassHeading` di iPhone. Tanpa kompas
  (atau di desktop), pemain dikenali dari warna baju saja; lobby menandai HP yang punya kompas.
- Kode ada di `src/mp/`.

Untuk mencoba tanpa internet di satu komputer, buka dua tab `…/game/?net=local` di browser yang sama.

## Versi web (GitHub Pages)

Workflow `.github/workflows/deploy-web.yml` menerbitkan game di `/game/` (alamat utama situs meneruskan ke sana), `/tentang/`, `/privasi/` dan `/ketentuan/`
ke GitHub Pages setiap push ke `main`. Aktifkan sekali di Settings → Pages → Source: GitHub Actions.
Langkah domain sendiri dan checklist sebelum tayang: `replica/deploy.md`.

## Bangun APK Android di komputer sendiri

Butuh Node 24 (untuk Capacitor CLI 9), JDK 21, dan Android SDK (platform 37).

```bash
npm run build
npx -p node@24 -- node node_modules/@capacitor/cli/bin/capacitor sync android
cd android && ./gradlew assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`. Atau buka folder `android/` di Android Studio.

## Tes

```bash
npx vitest run                     # unit: aturan pertandingan, senjata, gelombang, progres
npx playwright test --trace off    # e2e di HP dan laptop (Chromium)
```

## Struktur

- `src/platform/`: kamera, sensor orientasi, getar, penyimpanan, lifecycle (semua beda web/native di sini)
- `src/ar/`: matematika orientasi dan FOV (murni, dites)
- `src/game/`: loop game, drone, boss, gelombang, power-up, senjata, progres (kredit, peti, kosmetik)
- `src/app/`: layar dan alur (beranda, Gudang senjata, Loker, pengaturan, hasil)
- `src/render/`: model drone prosedural, efek ledakan
- `src/ui/`, `src/fx/`, `src/audio/`: HUD, kilatan tembakan, efek suara sintetis
- `android/`: proyek Capacitor; izin kamera di `AndroidManifest.xml`, `CameraWebChromeClient.java`
- `brand/`: logo dan ikon KITAR (SVG). `node scripts/build-brand.mjs` lalu `node scripts/render-brand.cjs` membuat ulang SVG, PNG ikon Android, splash, favicon dan gambar sosial
- `replica/`: dokumen perencanaan (recon, arsitektur, desain, brand, log build)
- `design.html`: galeri sistem desain HUD
