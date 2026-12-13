# Checkpoint lifecycle aset — 13 Desember 2026

Melanjutkan checkpoint `ec59ac8` pada branch `fix/first-customer-uat-corrective`. Semua pengujian memakai fixture fiktif, browser lokal, backend lokal, dan PostgreSQL disposable `127.0.0.1:55439/madrasaqu_corrective_057_clean`; production tidak disentuh.

## Halaman yang ditutup

- **36 Klasifikasi aset PASS.** Browser membuat `QA-ACAT-13DEC`, edit nama, membuat `QA-ASUB-13DEC` dalam kategori tersebut, edit nama, lalu menghapus keduanya. PG membaca `deleted_at` keduanya dan FK parent asli. Tes role/tenant HTTP terdahulu tetap berlaku.
- **37 Tata ruang PASS sesuai fungsi existing.** Halaman adalah proyeksi aset per cabang dan ruang, bukan CRUD ruang. Browser menunjukkan aset/ruang/nilai pada Dwarka, 0 ruang untuk Noida sebelum transfer, serta tombol Transfer Assets membuka modul mutasi. Aset baru kemudian terlihat pada Noida setelah transfer; PG membaca lokasi Noida dan room terakhir.
- **38 Penanggung jawab PASS.** Browser mendaftarkan aset `AST-2026-000006` seharga 123000 di Dwarka, menyerahkan ke `releaseqa_staff_472d9fc6`, lalu check-in GOOD. Riwayat browser menampilkan Returned. PG membaca assignment nonaktif, tanggal kembali, dan user yang tepat. Form awal menampilkan siswa/wali meski label Guru/Pegawai; sekarang endpoint baru mengembalikan staf aktif pada cabang aset, terproteksi permission/scope dan tanpa email/hash. Tes negatif menolak siswa/tenant asing 400 tanpa assignment baru, admin cabang terhadap aset Noida 403. Browser setelah login ulang tidak menampilkan siswa/wali.
- **39 Mutasi PASS.** Browser memindah aset fixture dari `DEL-MAIN/QA-Room-BROWSER` ke `NOI-EXT/QA-Room-Noida-13DEC`; PG membaca lokasi, ruang, dan satu riwayat asal/tujuan/alasan. Form awal menawarkan aset DISPOSED dan SQL function tidak punya guard status. UI/service sekarang menolaknya; migration additive `058_disposed_asset_movement_guard.sql` memasang trigger PostgreSQL yang mengunci baris aset sebelum movement insert. Migration 058 diterapkan **hanya** ke database disposable sebagai upgrade dari 001–057 (1 baru, 57 up to date). Tes API dan pemanggilan SQL langsung terhadap aset disposed sama-sama ditolak; jumlah movement tidak berubah. Browser setelah login ulang hanya menawarkan aset aktif.

`npm run build:backend`, `npm run build:frontend`, dan `release-asset-recipient-scope-http.ts` PASS. Matriks terkini 35 PASS, 20 PARTIAL, 0 FAIL, 1 BLOCKED GPS opsional; 39 operasi/skenario bernama tersisa. Tidak ada secret dalam dokumen ini.

## Kondisi fixture dan langkah berikut

Aset `AST-2026-000006` saat ini **AVAILABLE di Noida** pada `QA-Room-Noida-13DEC`, assignment staf sebelumnya sudah Returned. Pertahankan aset ini untuk pengujian browser halaman 40 (servis dengan biaya/provider fiktif), 41 (disposal/approval yang sesuai kontrak), dan 42 (ekspor, warranty, filter, laporan disposed). Lalu tutup sisa kelompok sesuai matriks, bukan mengulang halaman PASS.

Migration 058 masih memerlukan clean migration test bersama regression akhir sebelum release. Koreksi FK production, Storage utama, migration production dan deployment tetap tahap Antigravity dengan persetujuan owner terpisah. Semua file owner/Antigravity yang sudah kotor sebelumnya tidak disentuh atau di-stage.
