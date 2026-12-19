<p align="center"><img src="brand/kitar-logo-dark.svg" alt="KITAR" width="420"></p>

# KITAR

Game tembak AR untuk HP: kamera belakang jadi arena, putar badan untuk membidik drone di sekelilingmu.
Mode Solo dengan gelombang drone dan boss, tiga senjata (Pistol, SMG, Peluncur Roket).
Web (Vite + TypeScript + Three.js), dibungkus Capacitor menjadi APK Android.

## Jalankan di browser HP

```bash
npm install
npm run dev
```

Buka alamat `https://<ip-laptop>:5173` yang dicetak Vite dari HP di Wi-Fi yang sama, lalu terima
peringatan sertifikat (sertifikat lokal). Kamera dan sensor butuh HTTPS.

Tanpa sertifikat: colok HP lewat USB, jalankan `adb reverse tcp:5173 tcp:5173`, lalu buka `http://localhost:5173` di Chrome HP.

Di desktop: seret mouse untuk melihat sekeliling, Spasi = tembak, 1/2/3 = senjata, R = isi ulang, A = bidik, Esc = jeda.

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

## Main bareng teman (Free For All, 2–6 pemain)

Semua pemain di tempat yang sama, masing-masing pakai HP sendiri, di browser atau APK.

1. Tiap pemain: **Main bareng teman** → isi nama → pilih warna baju (atau **Scan baju** dengan kamera depan).
   Pakai baju yang warnanya jelas beda: warna itulah yang membedakan siapa yang kena tembak.
2. Satu orang **Buat room**, lalu bacakan kode 4 hurufnya. Yang lain masukkan kode → **Gabung**.
3. Tunggu semua "siap" (kamera belakang menyala dan pendeteksi orang termuat, sekali unduh sekitar 18 MB).
   Host memilih target tag dan batas waktu, lalu **Mulai pertandingan**.
4. Arahkan crosshair ke teman. Bingkai jadi merah saat terkunci, tekan tembak. Perisai menyerap dulu,
   lalu darah. Yang darahnya habis tumbang 5 detik, lalu kembali dengan perisai penuh.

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

Untuk mencoba tanpa internet di satu komputer, buka dua tab `…/?net=local` di browser yang sama.

## Versi web (GitHub Pages)

Workflow `.github/workflows/deploy-web.yml` menerbitkan game, `/tentang/`, `/privasi/` dan `/ketentuan/`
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
npx vitest run
```

## Struktur

- `src/platform/`: kamera, sensor orientasi, getar, penyimpanan, lifecycle (semua beda web/native di sini)
- `src/ar/`: matematika orientasi dan FOV (murni, dites)
- `src/game/`: loop game, drone, gelombang, senjata
- `src/render/`: model drone prosedural, efek ledakan
- `src/ui/`, `src/fx/`, `src/audio/`: HUD, kilatan tembakan, efek suara sintetis
- `android/`: proyek Capacitor; izin kamera di `AndroidManifest.xml`, `CameraWebChromeClient.java`
- `brand/`: logo dan ikon KITAR (SVG). `node scripts/build-brand.mjs` lalu `node scripts/render-brand.cjs` membuat ulang SVG, PNG ikon Android, splash, favicon dan gambar sosial
- `replica/`: dokumen perencanaan (recon, arsitektur, desain, brand, log build)
- `design.html`: galeri sistem desain HUD
