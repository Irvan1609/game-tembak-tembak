# Komponen HUD

Sumber: `replica/recon.md` (daftar komponen), `tokens.json`. Kode: `src/ui/hud.ts`, `src/ui/hud.css`,
`src/fx/muzzle-flash.ts`, `src/audio/sfx.ts`. Halaman uji: `design.html` (galeri) dan `design.html#demo`.

Tidak ada tangkapan layar game asli yang dipakai (`replica/screens/` kosong). Semua ukuran dan bentuk
di bawah ini dirancang sendiri untuk HUD AR neon, bukan diukur dari game aslinya.

## Prinsip

1. **Kamera = latar yang tidak diketahui.** Semua teks HUD duduk di atas **scrim** (`scrim` α 0,8 + blur 6px).
   Kontras dicek terhadap scrim di atas kamera hitam *dan* putih. Hasilnya 27 pasangan, 0 gagal AA.
2. **Aturan dua garis.** Grafik tanpa panel (crosshair, panah musuh) digambar dua kali: garis luar `outline`
   4px di bawah, garis neon 2px di atas. Hasilnya terbaca di dinding putih maupun ruangan gelap.
3. **Neon = makna, bukan hiasan.** `accent` (cyan) = bidikan & senjata aktif, `hp` (hijau) = darah,
   `shield` (ungu) = perisai, `danger` (merah) = musuh/bahaya, `warning` (kuning) = reload/amunisi rendah,
   `fire` = tombol tembak. Glow hanya pada elemen aktif.
4. **Ibu jari.** Semua target sentuh ≥ 48px. Tembak 104px di kanan bawah, AIM 64px di sebelah kirinya,
   senjata di kolom kiri bawah. Mode kidal (`data-hand="left"`) mencerminkan baris bawah.
5. **Tidak ada hex di komponen.** Semua warna dari `tokens.css` (dibuat dari `tokens.json` oleh `npm run tokens`).
6. **Gerak berkurang.** `prefers-reduced-motion`: tanpa guncangan layar, tanpa denyut, kilatan 60% lebih kecil.

## Tata letak (portrait, 390×844 sebagai acuan)

```
┌──────────────────────────────────────┐
│ [▣ perisai ▬▬▬▬ 50] [GELOMBANG] [SKOR]│  hud-top: vitals | wave | skor + jeda
│ [✚ darah  ▬▬▬▬ 100] [   3    ] [ ❚❚ ] │
│                                       │
│  ◄ panah musuh di tepi layar ►        │
│                 ┼   crosshair         │
│                                       │
│ [1 ▸]                       [ 11/12 ] │  ammo di atas tombol tembak
│ [2 ▸]                                 │
│ [3 ▸]           (AIM)       ( TEMBAK )│  hud-bottom
└──────────────────────────────────────┘
safe-area-inset dihormati di keempat sisi.
```

## Spesifikasi

```
Vitals (darah & perisai)
  bagian    ikon + bar + angka, perisai di atas darah; perisai bersegmen 4 (tiap 25%)
  states    darah: ok | low (≤35%, kuning) | critical (≤15%, merah berdenyut)
            perisai: ok | recharging (kilau bergerak) | broken (garis putus-putus, angka redup)
  gerak     fill langsung (120ms); "ghost" putih menyusul 400ms setelah jeda 250ms (terlihat berapa yang hilang)
  tokens    hp, shield, track α .85, outline, text, fs-sm, radius-pill, bar-height 10 (perisai 7)
  a11y      role=group "Kondisi"; tiap bar role=meter dengan aria-valuenow/max
  used on   S05, S06
```

```
Crosshair
  variants  pistol (4 garis + titik), smg (cincin sebar + 4 garis pendek), rocket (braket sudut + garis jarak)
  states    idle, target (merah saat di atas musuh), aim (garis merapat), spread (--gap/radius cincin dari derajat sebar),
            kick (mundur 3–10px, 70ms), hit (X putih 140ms), kill (X merah tebal 260ms), reloading (busur kuning 0→100%)
  tokens    accent, danger, text, warning, outline, glow-sm, size crosshair 48
  a11y      aria-hidden (informasi yang sama ada di ammo & bunyi)
  used on   S05, S06
```

```
WeaponSwitcher (ganti 3 senjata)
  bentuk    kolom 3 tombol 56×66 di kiri bawah: nomor (1/2/3), ikon siluet buatan sendiri, bar amunisi mini
  states    aktif (aria-pressed, garis + glow accent), tidak aktif (text-muted), reloading (bar kuning), empty (merah)
  input     pointerdown (tanpa jeda klik), keyboard 1/2/3 di desktop, Enter/Spasi saat fokus
  tokens    surface-raised α .6, border, accent, warning, danger, radius-md, size weapon-btn
  a11y      <button> asli, role=group "Senjata", aria-label "SMG, amunisi 22 dari 40, mengisi ulang"
  used on   S04, S05
```

```
FireButton (tombol tembak)
  bentuk    lingkaran 104px, gradien fire-hi → fire, cincin outline 3px + cincin fire 2px, ikon ledakan
  states    semi (siap), auto (ditahan: cincin berdenyut 180ms), pressed (skala .93 + glow-lg),
            reloading (desaturasi + cincin progres kuning di luar), empty (latar scrim, ikon merah)
  input     pointerdown = tekan, pointerup/cancel = lepas, pointer capture (jari boleh bergeser), tanpa menu konteks
  tokens    fire, fire-hi, on-fire, outline, warning, glow-md/lg, size fire-btn
  kontras   ikon on-fire pada fire-hi 3,27:1 / fire 3,61:1 (grafik UI, batas 3:1)
  a11y      <button aria-label="Tembak">, Spasi di desktop
  used on   S05
```

```
AimButton
  bentuk    lingkaran 64px, garis accent, ikon lingkaran bidik
  states    mati (scrim α .6), aktif (isi accent, ikon on-accent, glow-lg)
  perilaku  toggle (bukan tahan): satu ibu jari tetap bebas untuk menembak
  a11y      aria-pressed, aria-label "Bidik"
  used on   S05
```

```
AmmoCounter
  bentuk    "11 / 12" (hud-num 32px tabular) di atas tombol tembak
  states    ok, low (≤25% magasin, kuning), empty ("KOSONG", merah), reloading ("ISI ULANG", kuning)
  used on   S05
```

```
WavePill / Score
  bentuk    label kecil berhuruf kapital + angka besar accent + "n musuh"
  states    normal, boss (label "Boss", angka merah)
  a11y      role=status (pembaca layar mengumumkan gelombang baru)
  used on   S05, S06
```

```
EdgeArrows (musuh di luar layar)
  bentuk    segitiga 28px dua lapis, diproyeksikan ke kotak tepi layar 34px dari tepi, menunjuk ke arah musuh
  states    normal, attacking (berdenyut 400ms)
  input     daftar sudut di bidang layar (dihitung dari yaw/pitch musuh relatif ke kamera di M2)
  used on   S05
```

```
DamageVignette
  variants  hp (merah dari tepi), shield (ungu dari tepi)
  states    hit (450ms memudar), critical (merah berdenyut terus saat darah ≤15%)
  used on   S05
```

```
MuzzleFlash (efek kilatan tembakan), canvas 2D di atas scene 3D dan HUD
  asal      tepi bawah-tengah layar ("laras" di bawah HP); jejak peluru melesat ke crosshair
  pistol    r 46px, 5 duri, 70ms, jejak, cahaya layar 10%, guncang 2px
  smg       r 32px, 4 duri, 45ms, jejak, cahaya 5%, tanpa guncang (12×/detik akan melelahkan)
  rocket    r 90px, 7 duri, 140ms, tanpa jejak (roket 3D di M2), 7 kepulan asap, cahaya 22%, guncang
  warna     flash-core → flash-mid → flash-outer (composite "lighter"), asap smoke
  biaya     canvas hanya digambar saat ada efek; DPR maks 2; tidak ada alokasi besar per frame
  uji       timeScale (tombol "Gerak lambat" di demo) untuk meninjau satu frame
```

```
Tombol ikon kecil (jeda)
  ukuran    48×48, scrim, ikon 22px, focus-visible 2px accent
  used on   S05, S08
```

## Efek suara sintetis (`src/audio/sfx.ts`)

Semua suara dibuat dari Web Audio API: osilator, noise putih (1,5 dtk, dibuat sekali), filter biquad,
envelope eksponensial, waveshaper. **Tidak ada file audio.** Rantai: suara → (stereo panner) → bus →
compressor (−14 dB, 6:1) → master (volume) → speaker. `AudioContext` dibuka pada gestur pertama.

| id | resep | durasi |
| --- | --- | --- |
| pistol | noise band-pass 2,2→0,9 kHz + sinus 170→55 Hz + klik 3,5 kHz, pitch acak ±4% | 130 ms |
| smg | noise high-pass 1,4 kHz + kotak 230→90 Hz | 60 ms |
| rocket | sinus 95→38 Hz + desis low-pass 0,5→3,2 kHz + letupan band-pass | 500 ms |
| explosion | noise low-pass 1,6 kHz→160 Hz + sub 70→28 Hz lewat soft-clip | 1 dtk |
| empty | klik kering 2,6 kHz | 25 ms |
| reload | klik, gesekan, klik | 340 ms |
| switch | dua klik naik | 90 ms |
| hit / kill | blip segitiga 1,5→1,9 kHz / dua nada kotak naik | 50 / 150 ms |
| shieldHit / shieldBreak / shieldUp | ping sinus turun / tiga nada kaca turun + serpihan / sapuan naik | 140 / 400 / 350 ms |
| hurt | gergaji 120→70 Hz lewat low-pass 700 Hz | 200 ms |
| aim, ui | blip pendek | 40–60 ms |

Batas: maksimal 10 suara bersamaan (SMG dibuang lebih dulu). `play(id, pan)` menerima posisi kiri-kanan
untuk drone. PannerNode 3D penuh ada di M4.

## Belum dibangun di sini (milik layar lain)

Kartu power-up (S07), banner boss (S06), modal izin (S02), layar hasil (S09), pengaturan (S10).
Semua memakai token yang sama dan dibuat saat `/replica-build` mencapai layar itu.
