# Arsitektur: game tembak AR web (membangun ulang fitur inti mode Solo)

Sumber: `replica/recon.md`, `replica/features.csv` (2026-12-19).
Nama game masih placeholder (`game-tembak-tembak`) sampai `/replica-brand`.

Target: **satu basis kode** yang
1. jalan di browser HP (Chrome Android, Safari iOS) lewat HTTPS untuk dites cepat, dan
2. dibungkus Capacitor menjadi **APK Android** tanpa menulis ulang apa pun.

## Stack

| lapisan | pilihan | versi (npm, 2026-12-19) | alasan |
| --- | --- | --- | --- |
| bundler / dev server | Vite | 8.4.x | start instan, `--host` untuk dites dari HP, output `dist/` statis yang langsung dipakai Capacitor |
| HTTPS dev | @vitejs/plugin-basic-ssl | 2.3.x | kamera dan sensor wajib *secure context*; sertifikat lokal agar HP di Wi-Fi yang sama bisa membuka `https://<ip>:5173` |
| bahasa | TypeScript (strict), tanpa framework UI | 7.1.x | game loop tidak butuh virtual DOM; UI menu cukup DOM + CSS biasa |
| 3D | Three.js | 0.187.x | `WebGLRenderer({ alpha: true })` digambar transparan di atas `<video>` kamera |
| shell native | @capacitor/core, @capacitor/cli, @capacitor/android | 9.2.x | membungkus `dist/` ke WebView Android; proyek `android/` di-commit |
| getar | @capacitor/haptics | 9.0.x | API sama di web (fallback `navigator.vibrate`) dan native |
| lifecycle | @capacitor/app | 9.0.x | jeda saat app ke background, tombol back Android |
| penyimpanan | @capacitor/preferences | 9.0.x | skor & pengaturan; di web otomatis memakai localStorage |
| layar | @capacitor/screen-orientation, @capacitor/status-bar | 9.0.x | kunci portrait, sembunyikan status bar saat bermain |
| audio | Web Audio API (tanpa library) | — | SFX disintesis di kode: tidak ada file aset berlisensi, latensi rendah |
| tes unit | Vitest | 5.1.x | logika murni (matematika orientasi, senjata, gelombang) |
| tes e2e | Playwright | 1.66.x | alur menu + sensor & kamera di-*mock* |
| hosting web | statis HTTPS (GitHub Pages / Netlify / Vercel) | — | cukup untuk tes di HP; tidak ada server |
| database, auth, pembayaran, email, jobs | **tidak ada** | — | semua di luar slice (lihat recon). Game 100% offline |

`@capacitor/app`, `preferences`, `screen-orientation`, dan `status-bar` adalah tambahan kecil di luar
tiga paket yang diminta. Semuanya plugin resmi Capacitor dan bisa dibuang kalau tidak mau.

### Konfigurasi kunci

```ts
// capacitor.config.ts
import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.example.tembaktembak',   // ganti setelah replica-brand
  appName: 'Tembak Tembak',            // placeholder
  webDir: 'dist',
  android: { allowMixedContent: false },
};
export default config;
```

```xml
<!-- android/app/src/main/AndroidManifest.xml (tambahan) -->
<uses-permission android:name="android.permission.CAMERA" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
<uses-feature android:name="android.hardware.sensor.gyroscope" android:required="false" />
```

`getUserMedia` di WebView Capacitor memicu dialog izin kamera runtime Android lewat
`BridgeWebChromeClient`, jadi tidak perlu plugin kamera. `deviceorientation` di WebView Android
tidak butuh izin. Uji keduanya di perangkat nyata pada milestone M0.

## Struktur proyek

```
index.html                  # <video id="cam"> + <canvas id="gl"> + <div id="ui">
vite.config.ts              # basicSsl(), server.host: true, build.target: 'es2022'
capacitor.config.ts
tsconfig.json
android/                    # dibuat `npx cap add android`, di-commit
src/
  main.ts                   # bootstrap, pilih adapter platform, mulai state machine
  app/
    state.ts                # mesin state layar: home → permission → calibrate → playing ⇄ paused → powerup → gameover
    screens/                # satu file per layar S01–S11 (DOM murni)
  platform/                 # SEMUA beda web vs native ada di sini, sisanya tidak tahu
    camera.ts               # getUserMedia(facingMode: environment), stop/restart, state ditolak
    orientation.ts          # deviceorientation + requestPermission iOS + fallback drag mouse
    haptics.ts              # @capacitor/haptics
    storage.ts              # @capacitor/preferences, JSON bervesi
    lifecycle.ts            # visibilitychange + App.addListener('appStateChange'), tombol back
    wakelock.ts             # Screen Wake Lock API bila ada
  ar/
    orientation-math.ts     # MURNI: alpha/beta/gamma + orientasi layar → quaternion (dites unit)
    camera-rig.ts           # terapkan quaternion + offset kalibrasi ke THREE.PerspectiveCamera
    fov.ts                  # cocokkan FOV vertikal Three dengan video (object-fit: cover)
  game/
    loop.ts                 # logika fixed step 60 Hz, render via requestAnimationFrame
    world.ts                # daftar entitas, pool objek
    weapons.ts              # stat + state (amunisi, reload, cooldown)
    targeting.ts            # raycast dari tengah layar, sebaran SMG, titik lemah
    projectiles.ts          # roket + ledakan area
    enemies.ts              # jenis drone + perilaku
    bosses.ts
    waves.ts                # MURNI: nomor gelombang → daftar spawn (dites unit)
    powerups.ts
    scoring.ts
  render/
    scene.ts                # renderer, lampu, pixelRatio dibatasi
    meshes.ts               # drone & boss prosedural (geometri sederhana, tanpa model impor)
    effects.ts              # muzzle flash, ledakan, partikel (instanced)
  audio/
    sfx.ts                  # sintesis Web Audio: tembakan per senjata, ledakan, kena, drone, boss
  ui/
    tokens.css              # dari /replica-design
    hud.css
  data/
    schema.ts               # tipe data di bawah
    balance.ts              # angka senjata, musuh, gelombang
tests/
  unit/                     # vitest
  e2e/                      # playwright
replica/                    # dokumen perencanaan (tidak di-bundle)
```

Perintah:

```bash
npm run dev            # vite --host, HTTPS, buka https://<ip-laptop>:5173 dari HP
npm run build          # tsc --noEmit && vite build → dist/
npx cap sync android   # salin dist/ + plugin ke android/
npx cap run android    # pasang ke HP via USB (butuh Android SDK + JDK)
```

Alternatif tanpa sertifikat: `adb reverse tcp:5173 tcp:5173`, lalu buka `http://localhost:5173` di
Chrome HP. `localhost` dihitung *secure context*.

## Skema data

Tidak ada database server, jadi tidak ada `schema.sql`. Yang ada:
- **data persisten** di Preferences/localStorage, yaitu JSON dengan nomor versi
- **data statis** (balance) di kode
- **state run** di memori

Jumlah entitas: 9 (sesuai recon). Akses: hanya perangkat itu sendiri; tidak ada data pengguna yang keluar.

```ts
// src/data/schema.ts

// ---- persisten (storage key → tipe) ----
export interface SaveV1 {
  version: 1;
  settings: Settings;
  bestScores: BestScore[];      // maks 10, urut skor turun
  calibration?: { yawOffsetRad: number; fovDeg: number };
  tutorialSeen: boolean;
}
export interface Settings {
  sfxVolume: number;            // 0..1
  sensitivity: number;          // 0.5..2, hanya untuk fallback drag
  haptics: boolean;
  leftHanded: boolean;          // tombol FIRE di kiri
  cameraEnabled: boolean;       // false = latar gelap
}
export interface BestScore { score: number; wave: number; kills: number; accuracy: number; at: string /* ISO UTC */ }

// ---- statis (balance.ts) ----
export type WeaponClass = 'pistol' | 'smg' | 'rocket';
export interface WeaponDef {
  id: WeaponClass;
  fireMode: 'semi' | 'auto' | 'projectile';
  damage: number; fireRate: number;          // tembakan/detik
  magazine: number; reloadMs: number;
  spreadDeg: number; aimSpreadDeg: number; aimZoom: number;
  projectileSpeed?: number; splashRadius?: number; splashDamage?: number;
}
export interface EnemyDef {
  id: string; hp: number; speed: number;     // m/detik
  behavior: 'hover' | 'dive' | 'shooter' | 'shielded' | 'hunter';
  contactDamage: number; attackIntervalMs: number;
  weakPointMult: number; score: number; radius: number;
}
export interface BossDef { id: string; hp: number; phases: AttackPattern[]; firstWave: number }
export interface WaveDef { n: number; spawns: { enemy: string; count: number; gapMs: number }[]; bossId?: string }
export interface PowerUpDef { id: string; maxLevel: 3; effect: (lvl: 1|2|3) => Modifier }

// ---- memori (per run) ----
export interface Run {
  startedAt: number; wave: number; score: number; kills: number;
  shots: number; hits: number; hp: number; maxHp: number;
  shield: number; maxShield: number; lastHurtAt: number;   // perisai menyerap damage dulu, pulih setelah 3 dtk
  weapon: WeaponClass; ammo: Record<WeaponClass, number>;
  powerUps: { id: string; level: number }[];
  bossesDefeated: string[];
}
export interface Enemy {               // posisi di sekitar pemain (pemain di titik 0,0,0)
  id: number; def: string; hp: number;
  yaw: number; pitch: number; dist: number;   // rad, rad, meter
  state: 'spawning' | 'approach' | 'attack' | 'dying';
}
```

Batasan keras (setara "constraint" database):
- Damage mengurangi `shield` dulu, sisanya `hp`. `shield` pulih 10/dtk setelah 4,5 dtk tanpa terkena (`src/data/balance.ts`).
- `hp` pemain tidak pernah > `maxHp`; run berakhir tepat sekali saat `hp <= 0` (guard di `state.ts`).
- Musuh hanya spawn di `pitch` −15°…+45° dan `dist` 4–14 m, supaya tidak muncul di lantai/di dalam tubuh pemain.
- Maksimal musuh hidup bersamaan dibatasi (mis. 12) untuk performa.
- `SaveV1` divalidasi saat dibaca; versi tidak dikenal → pakai default, tidak crash.

### Angka awal (rancangan sendiri, disetel saat playtest)

| senjata | mode | damage | laju | magasin | reload | sebar / AIM |
| --- | --- | --- | --- | --- | --- | --- |
| Pistol | semi (tap) | 25 | maks 4/dtk | 12 | 1,0 dtk | 0,5° / 0,2°, zoom 1,3× |
| SMG | auto (tahan) | 9 | 12/dtk | 40 | 1,6 dtk | 3° / 1,5°, zoom 1,2× |
| Peluncur roket | proyektil 18 m/dtk | 120 langsung + 80 area (r 2,5 m) | 0,8/dtk | 3 | 2,2 dtk | 0° / 0°, zoom 1,5× |

| drone (nama sementara) | hp | perilaku |
| --- | --- | --- |
| Drone ringan | 30 | cepat, menukik ke pemain |
| Drone penembak | 50 | menjaga jarak, menembak proyektil yang bisa dihindari dengan berputar |
| Drone lapis baja | 140 | lambat, perisai depan; titik lemah di belakang |

Boss di setiap gelombang ke-5. Gelombang n: jumlah musuh ≈ `3 + 1.5n`, campuran jenis bertambah per gelombang.

## "API": antarmuka internal per alur

Tidak ada route HTTP, webhook, atau background job. **Jumlah route: 0.**
Yang setara adalah transisi state dan event di dalam game:

| event / fungsi | fungsi | dipanggil oleh | input | output | alur |
| --- | --- | --- | --- | --- | --- |
| `platform.camera.start()` | nyalakan kamera belakang | S02 | — | `ok` / `denied` / `unavailable` / `insecure` | F01, F05 |
| `platform.orientation.request()` | minta izin + mulai baca sensor | S02 (dari tap) | — | `ok` / `denied` / `no-sensor` (→ fallback drag) | F01, F05 |
| `rig.calibrate()` | set yaw 0 = arah HP sekarang | S03, S08 | quaternion saat ini | `yawOffset` | F01, F02 |
| `game.start(loadout)` | mulai run | S03/S04, S09 | `WeaponClass` | `Run` | F01, F04 |
| `game.fire(down: boolean)` | tekan/lepas FIRE | HUD | — | event `hit`, `kill`, `miss` | F02 |
| `game.setAim(on)` | AIM/zoom | HUD | boolean | — | F02 |
| `game.switchWeapon(cls)` | ganti senjata (batalkan reload) | HUD | `WeaponClass` | — | F03 |
| `game.reload()` | reload manual | HUD / otomatis saat kosong | — | — | F02 |
| `waves.next()` | mulai gelombang berikut | loop | nomor | `WaveDef` | F02 |
| `on('bossDefeated')` | tawarkan power-up | loop → S07 | bossId | 3 pilihan power-up | F02 |
| `game.pause()` / `resume()` | jeda | S08, lifecycle | — | — | F02 |
| `on('playerDead')` | akhiri run, simpan skor | loop → S09 | `Run` | `BestScore`, `isRecord` | F02, F04 |
| `storage.load()` / `save()` | baca/tulis `SaveV1` | main, S09, S10 | — | `SaveV1` | semua |
| `haptics.impact(kind)` | getar | tembak, kena, ledakan | `light` / `medium` / `heavy` | — | F02 |
| `sfx.play(id, pos?)` | suara | semua | id + posisi opsional | — | F02 |

## Bagian yang menggigit

- **Sumbu sensor:** `alpha/beta/gamma` → quaternion dengan urutan `YXZ`, dikalikan rotasi −90° di X dan
  koreksi `screen.orientation.angle`. Three.js sudah tidak menyertakan `DeviceOrientationControls`, jadi
  tulis sendiri di `orientation-math.ts` dan beri tes unit untuk 6 pose standar.
- **Gimbal & drift:** pitch dekat ±90° tidak stabil, jadi batasi area spawn. Yaw relatif bisa drift tanpa
  kompas: sediakan tombol kalibrasi ulang. `alpha` di Android relatif kecuali `deviceorientationabsolute`.
- **Izin:** iOS Safari wajib `DeviceOrientationEvent.requestPermission()` dari gestur tap. Kamera butuh HTTPS
  atau localhost. Browser in-app (Instagram/TikTok) sering memblokir kamera: tampilkan "buka di Chrome/Safari".
  Di APK: izin kamera runtime Android lewat dialog sistem.
- **FOV:** video ditampilkan `object-fit: cover`, jadi FOV yang terlihat bergantung pada rasio crop.
  Mulai dengan FOV horizontal kamera ≈ 67°, hitung FOV vertikal Three dari rasio layar, dan sediakan slider
  di kalibrasi. Tidak ada API yang memberi FOV kamera secara pasti di web.
- **Performa & panas:** batasi `devicePixelRatio` ke 1,5–2, pakai `InstancedMesh` untuk partikel, pool
  objek (tidak ada alokasi di loop), tanpa bayangan dinamis, resolusi video ≤ 1280×720.
- **Audio:** `AudioContext` dibuat/dilanjutkan pada tap pertama. SMG 12 tembakan/dtk perlu voice-limiting
  (maks 8 suara bersamaan).
- **Lifecycle:** tab tersembunyi / app ke background → jeda game, hentikan kamera; saat kembali, minta ulang
  kamera. Tombol back Android = jeda, bukan keluar.
- **Layar mati:** Screen Wake Lock API di web. Di WebView Android dukungannya perlu dicek di M0; kalau tidak
  jalan, tambah plugin keep-awake.
- **Data yang hilang:** penyimpanan lokal bisa dihapus pengguna; skor terbaik tidak dijanjikan permanen.
- **Offline:** tidak ada jaringan sama sekali, jadi tidak ada idempotensi/race server, zona waktu hanya untuk
  tanggal skor (simpan ISO UTC, tampilkan lokal), dan tidak ada data pribadi (tidak perlu hapus akun).
- **Build Android:** butuh JDK + Android SDK di mesin yang membuat APK. Container cloud ini tidak punya
  perangkat, jadi tes di HP dilakukan oleh kamu.

## Urutan pembangunan

**M0. Kerangka (proof of stack)**
Vite + TS + Three + Capacitor, `npx cap add android`, halaman yang menampilkan kamera belakang + kubus 3D
yang tetap di satu arah saat HP diputar. Dites di Chrome Android (HTTPS) dan sebagai APK debug.
Layar: placeholder S01, S02, S05.

**M1. Irisan vertikal (jelek tapi jalan)**
S01 → S02 → S05 → S09 → MAIN LAGI. Satu jenis drone muncul di sekitar 360°, crosshair, FIRE Pistol dengan
raycast, drone menyerang, darah turun, game over, skor terbaik tersimpan. Satu suara tembakan.
Data: `Run`, `Enemy`, `WeaponDef(pistol)`, `SaveV1.bestScores`. Fungsi: `camera.start`, `orientation.request`,
`game.start`, `game.fire`, `on('playerDead')`, `storage`.

**M2. Must-have**
- SMG + Peluncur roket, ganti senjata di HUD (F03)
- 3 jenis drone, tabel gelombang yang makin sulit, boss tiap 5 gelombang + bar darah boss (S06)
- Panah musuh di luar layar, hit marker, kilat damage, nomor gelombang
- Kalibrasi (S03), semua state izin (S02, F05), jeda otomatis (S08)
- SFX tembakan per senjata, getar via Haptics
- Tes unit: orientasi, gelombang, senjata

**M3. Should-have**
AIM/zoom, amunisi & reload, titik lemah, power-up setelah boss (S07), pengaturan (S10), skor terbaik (S11),
fallback drag di desktop, mode tanpa kamera, tutorial singkat, SFX ledakan/kena/drone/boss.

**M4. Could-have**
Gelombang tanpa akhir setelah semua boss, drone pembantu, suara terarah 360° (PannerNode), PWA, pilih senjata awal (S04).

**M5. Perbaikan dari `/replica-entrepreneur`**
Diisi setelah skill itu dijalankan.
