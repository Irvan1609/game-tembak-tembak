# game-tembak-tembak

Game tembak AR untuk HP: kamera belakang jadi arena, putar badan untuk membidik drone di sekelilingmu.
Mode Solo dengan gelombang drone dan boss, tiga senjata (Pistol, SMG, Peluncur Roket).
Web (Vite + TypeScript + Three.js), dibungkus Capacitor menjadi APK Android.

Nama game masih sementara.

## Jalankan di browser HP

```bash
npm install
npm run dev
```

Buka alamat `https://<ip-laptop>:5173` yang dicetak Vite dari HP di Wi-Fi yang sama, lalu terima
peringatan sertifikat (sertifikat lokal). Kamera dan sensor butuh HTTPS.

Tanpa sertifikat: colok HP lewat USB, jalankan `adb reverse tcp:5173 tcp:5173`, lalu buka `http://localhost:5173` di Chrome HP.

Di desktop: seret mouse untuk melihat sekeliling, Spasi = tembak, 1/2/3 = senjata, R = isi ulang, A = bidik, Esc = jeda.

## Bangun APK Android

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
- `replica/`: dokumen perencanaan (recon, arsitektur, desain, log build)
- `design.html`: galeri sistem desain HUD
