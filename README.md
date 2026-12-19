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
