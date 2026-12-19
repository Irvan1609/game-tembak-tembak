# Checklist deploy: KITAR

Tanggal: 2026-12-19  Commit dasar: 5648445 (+ commit deploy ini)  **Lampu hijau dari pengguna: ya (2026-12-19), versi browser di GitHub Pages**

Status: **LIVE (pratinjau browser) sejak 2026-12-19** di https://irvan1609.github.io/game-tembak-tembak/
(commit 291ed83, run Deploy web 50492590345; job deploy gagal sekali karena Pages belum aktif, lalu dijalankan ulang dan lolos).
Diverifikasi di situs live: `/`, `/tentang/`, `/privasi/`, `/ketentuan/`, favicon dan og.png membalas 200;
alur buka → Main → Izinkan → Lanjut → Mulai sampai status `playing` tanpa error konsol.
Pengguna memilih terbit dengan email kontak masih placeholder. Masih terbuka: uji FOV di HP sungguhan dan
email kontak di halaman privasi/ketentuan. Rilis Play Store tetap menunggu keduanya.

Update 2026-12-19 (commit c266cbb): mode **bareng teman** live. Deploy web, E2E dan Build APK hijau.
Dicek di situs live: model dan wasm MediaPipe membalas 200. Room PeerJS sungguhan dibuat dan digabungi dari
dua tab, kedua pemain siap dengan pendeteksi sungguhan, tembakan host menumbangkan klien, tanpa error.
Belum: uji 2+ HP sungguhan di satu ruangan (replica/test-plan.md, daftar manual 7–10).

## Preflight (semua harus lolos)

- [x] suite e2e hijau: 35/35 (`npm run e2e`, mobile 390 px + desktop 1440 px), stabil 3× berturut-turut
      (105/105); juga di CI (`e2e.yml`). 26 tes unit lolos.
- [x] tidak ada bug S1/S2 terbuka: 5 bug ditemukan (S2: 1, S3: 4), semua diperbaiki di 9dc210f (`replica/bugs.md`).
- [ ] **paritas, semua fitur wajib selesai**: GAGAL, 24 dari 25; skor 92,0.
      Yang belum: FOV kamera 3D vs video. Rumus dan slider sudah ada, tapi nilai default 65° belum
      diverifikasi di HP sungguhan. **Butuh uji di HP, dan uji di HP butuh HTTPS, jadi butuh deploy
      pratinjau** (lihat "Pratinjau untuk uji HP" di bawah).
- [x] sweep rebrand bersih: `sweep.py` exit 0.
- [x] listing toko lolos: `listing.py replica/launch/listing.json` 0 error 0 peringatan (juga `listing.en.json`).
- [x] build produksi lolos: `npm run build` (tsc + vite), juga dengan `BASE_PATH=/<nama-repo>/`.
- [ ] **kebijakan privasi dan ketentuan tayang**: GAGAL SEBAGIAN. Halaman `/privasi/` dan `/ketentuan/`
      sudah dibuat. Pemroses data: tidak ada (tanpa analitik, iklan, atau backend); host (GitHub Pages)
      disebut sebagai penyimpan log teknis. **Email kontak masih kosong** di kedua halaman.
- [x] penghapusan akun: tidak berlaku, karena tidak ada akun. Data lokal hilang dengan menghapus data situs atau mencopot aplikasi.
- [x] favicon, judul, gambar OG, ikon aplikasi milik KITAR (dicek dengan mata dan sweep).
- [x] banner cookie: tidak perlu, karena tidak ada cookie; hanya localStorage untuk skor dan pengaturan (esensial).

## Produksi

KITAR adalah situs statis + APK; tidak ada server sendiri.

- [x] database produksi: tidak ada (skor di perangkat).
- [x] env var: tidak ada rahasia. Satu variabel repo opsional: `BASE_PATH` (`/` kalau pakai domain sendiri).
- [x] Stripe: tidak dipakai (belum ada pembelian; lihat `launch/pricing.md`).
- [x] OAuth: tidak dipakai.
- [x] pengiriman email: tidak ada email keluar.

## Host: GitHub Pages

Dipilih karena repo sudah publik di GitHub, Actions sudah jalan, gratis, HTTPS otomatis, dan tidak
perlu akun baru. Workflow: `.github/workflows/deploy-web.yml` (build + `vitest` + Pages).

Langkah pengguna (sekali):
1. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Merge branch `claude/gifted-darwin-jkjd7s` ke `main`. Push ke `main` menjalankan deploy.
   Tombol "Run workflow" baru muncul setelah file workflow ada di `main`.
3. Alamat tanpa domain: `https://irvan1609.github.io/game-tembak-tembak/`
   (game di `/`, landing `/tentang/`, privasi `/privasi/`, ketentuan `/ketentuan/`).

Diuji lokal dengan subpath itu: tautan antar halaman, logo, dan memulai game dari landing berjalan, tanpa
error dan tanpa respons 4xx.

Catatan: GitHub Pages tidak bisa mengatur header HTTP (misalnya `Permissions-Policy`). Untuk game ini
tidak wajib; kalau nanti perlu, pindah ke Cloudflare Pages atau Netlify (file `_headers`).

## Domain (setelah pengguna membeli `kitargame.com`)

Pengguna membeli domain di registrar mana pun, lalu memasukkan domainnya di Settings → Pages → Custom
domain, dan membuat variabel repo `BASE_PATH` = `/`.

| record | nama | nilai |
| --- | --- | --- |
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| AAAA | @ | 2606:50c0:8000::153 |
| AAAA | @ | 2606:50c0:8001::153 |
| AAAA | @ | 2606:50c0:8002::153 |
| AAAA | @ | 2606:50c0:8003::153 |
| CNAME | www | irvan1609.github.io |
| TXT | `_github-pages-challenge-irvan1609` | nilai dari Settings (akun) → Pages → Verified domains, untuk mencegah domain diambil alih |

Nilai IP di atas adalah alamat GitHub Pages yang terdokumentasi; cocokkan lagi dengan dokumentasi
GitHub saat memasang.

- Host utama: **apex** (`kitargame.com`); `www` dialihkan otomatis oleh GitHub Pages.
- HTTPS: centang **Enforce HTTPS** setelah sertifikat terbit (biasanya beberapa menit sampai 24 jam).
- Email: tidak ada email keluar. Untuk alamat kontak (mis. `halo@kitargame.com`), pakai penerusan
  email dari registrar atau Cloudflare Email Routing; record MX/TXT-nya diberikan layanan itu. Karena
  domain tidak mengirim email, tambahkan juga:
  - TXT @ `v=spf1 -all` (kalau layanan penerusan tidak memberi SPF sendiri)
  - TXT `_dmarc` `v=DMARC1; p=reject; rua=mailto:<alamat kontak>`
  Mencegah orang lain memalsukan email atas nama domainmu. Kalau nanti mengirim email, ganti dengan
  SPF/DKIM dari penyedia dan mulai DMARC dari `p=none`.

## Pratinjau untuk uji HP

Kamera dan sensor gerak hanya jalan di HTTPS, jadi uji di HP perlu alamat HTTPS. Dua pilihan:
1. **Deploy Pages tanpa promosi** (rekomendasi): alamat github.io di atas, hanya dibagikan ke penguji.
   Halamannya publik bagi siapa pun yang tahu alamatnya. Butuh lampu hijau pengguna.
2. **Tanpa publikasi:** `npm run dev`, lalu HP lewat USB dengan `adb reverse tcp:5173 tcp:5173` dan buka
   `http://localhost:5173`. Atau pakai APK debug dari artifact Actions.

## Pemantauan (minggu pertama)

Tanpa melanggar janji "tanpa pelacak":
- [ ] Uptime: monitor HTTP gratis (mis. UptimeRobot) ke `/` dan `/privasi/`, peringatan ke email pengguna.
      Pengguna membuat akunnya sendiri.
- [ ] Error web: tidak ada SDK error-tracking (sesuai kebijakan privasi). Andalkan laporan pemain dan uji HP.
- [ ] Error Android: Android vitals di Play Console (crash dan ANR), tanpa SDK tambahan.
- [ ] Analitik: tidak ada. Kalau dipasang hitungan kunjungan tanpa cookie di landing, perbarui `/privasi/` dulu.
- [~] Alur inti di situs live: desktop/headless lolos sampai `playing` (2026-12-19); **di HP belum**.
- Pantau: tab Actions (build APK & deploy merah), status Pages, komentar penguji tertutup Play.

## Seluler: Google Play

Akun developer Google Play (biaya sekali US$25) dibuat dan dibayar oleh pengguna.

1. Buat keystore upload (perintah di README), simpan cadangannya, isi empat secret `KITAR_KEYSTORE_*` / `KITAR_KEY_*`.
2. `git tag v0.1.0 && git push origin v0.1.0` → workflow "Build APK" membuat AAB bertanda tangan + GitHub Release.
3. Play Console: buat aplikasi "Kitar: Tembak Drone AR", aktifkan **Play App Signing** (keystore tadi jadi upload key).
4. Isi listing (`replica/launch/listing.json`), keamanan data, rating konten, target 13+, URL privasi.
5. Unggah AAB ke **Closed testing**; akun pribadi baru wajib ≥12 penguji selama 14 hari berturut-turut.
6. Ajukan akses produksi → produksi bertahap (mis. 20%).

Diuji di sini: build rilis bertanda tangan (keystore uji) → `com.kitargame.app`, label "KITAR",
versionCode/versionName dari env. Belum diuji: AAB di Play Console, APK rilis di HP.

## Agar deploy lolos

1. ~~`/replica-test`~~ selesai: 35/35 lolos, 5 bug diperbaiki.
2. Uji FOV di HP (via pratinjau atau USB), lalu tandai fitur wajib terakhir selesai.
3. Isi email kontak di `/privasi/` dan `/ketentuan/`.
4. Lampu hijau pengguna → merge ke `main` (+ aktifkan Pages).
