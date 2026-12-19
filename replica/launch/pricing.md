# Harga KITAR

Tanggal: 2026-12-19. **Catatan:** `replica/feedback.md` dan `replica/fixes.md` belum ada
(`/replica-entrepreneur` belum dijalankan), jadi belum ada data keluhan pengguna soal harga. Bagian
itu kosong, bukan dikarang.

## Pembanding (halaman publik)

| aplikasi | model | harga yang terlihat | usia | sumber | dibaca |
| --- | --- | --- | --- | --- | --- |
| Game aslinya | gratis + pembelian dalam aplikasi: mata uang virtual, battle pass, aksesori senjata | angka harga tidak tampil di halaman yang dibaca | 18+ | [situs](https://lightwarsar.com/), [App Store](https://apps.apple.com/us/app/light-wars-ar-laser-tag-party/id6508168951), [Play](https://play.google.com/store/apps/details?id=com.lasertag.lightwars) | 2026-12-19 |
| Drone W.AR | gratis | tidak ada bagian pembelian dalam aplikasi di halaman App Store | 9+ | [App Store](https://apps.apple.com/us/app/drone-w-ar/id1448138247) | 2026-12-19 |
| Drone Strike 3D War: AR Game | gratis + pembelian dalam aplikasi | menurut hasil pencarian; halamannya sendiri tidak terbaca | ? | [App Store](https://apps.apple.com/us/app/id6677022093) | 2026-12-19 |

Kesimpulan: di kategori ini harga masuk adalah **gratis**. Pembedanya ada di *cara* memungut uang:
mata uang virtual dan battle pass adalah norma kategori ini.

## Model KITAR

**Gratis penuh, tanpa iklan. Nanti satu Paket Pendukung, sekali bayar, hanya tampilan.**

| paket | untuk siapa | harga | isi |
| --- | --- | --- | --- |
| Gratis | semua orang | Rp0 | seluruh permainan: semua senjata, gelombang, boss, pengaturan |
| Paket Pendukung *(belum dibuat)* | pemain yang mau mendukung | usulan Rp29.000 (≈ US$1,99) sekali bayar | warna senjata, crosshair, dan jejak tembakan; **tanpa keunggulan dalam permainan** |

Dua paket saja; tidak perlu paket ketiga sebelum ada pengguna.

Kenapa begini:
- Janji "tanpa akun, tanpa pelacak" (lihat `replica/brand.md` dan halaman privasi) tidak cocok dengan
  iklan berbasis profil ataupun mata uang virtual yang butuh akun.
- Satu harga yang jelas lebih mudah dipercaya daripada mata uang virtual.

## Aturan penagihan (dibangun ke produk saat Paket Pendukung dibuat)

- Sekali bayar, **bukan langganan**: tidak ada perpanjangan otomatis, tidak ada email tagihan.
- Tidak ada mata uang virtual, kotak acak (loot box), atau harga yang berubah per pemain.
- Tombol "Pulihkan pembelian" di Pengaturan.
- Semua isi permainan tetap gratis; kalau suatu saat ada mode baru, mode itu masuk ke Gratis.

## Pembayaran

- **Aplikasi Android di Google Play:** barang digital di dalam aplikasi wajib memakai **Google Play
  Billing** (bukan Stripe). Produk yang dibuat di Play Console nanti:
  `kitar_pendukung`, tipe *one-time product*, harga dasar Rp29.000, harga negara lain dari konversi
  otomatis Play. Butuh plugin billing Capacitor (belum dipasang).
- **Versi browser:** awalnya tanpa pembayaran. Kalau nanti dibuka, satu produk Stripe:
  *KITAR Paket Pendukung*, harga sekali bayar Rp29.000 (IDR) dan US$1,99 (USD), lewat Stripe Checkout.
  Karena tidak ada akun, buktinya disimpan sebagai kode pemulihan di perangkat. Itu butuh backend
  kecil (`/replica-backend`).
- Kedua produk dibuat sendiri oleh pemilik akun; tidak ada yang dibuat otomatis.
