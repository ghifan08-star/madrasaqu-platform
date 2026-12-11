# Checkpoint 2 — Comprehensive Corrective Maintenance, 11 Desember 2026

Lanjutan dari [checkpoint 31](31-comprehensive-corrective-maintenance-checkpoint.md). Pekerjaan lokal masih berlangsung pada branch `fix/first-customer-uat-corrective`. Dokumen ini mencatat perubahan setelah commit `e41515a`; tidak ada push, merge, deployment, atau perubahan production. File owner/Antigravity yang sudah modified atau untracked tetap dipertahankan dan tidak disertakan dalam commit checkpoint.

## Perubahan

- Platform setting per key sekarang dibaca/ditulis ke PostgreSQL atau Supabase sesuai mode database; pembaruan Supabase menjaga metadata `is_public` lama. Katalog platform memerlukan `features.view`; non-owner hanya menerima setting publik dan feature aktif.
- Lokalisasi sekolah di PostgreSQL memperbarui `schools`, `school_settings`, dan `audit_logs` dalam satu transaksi. Kesalahan pada salah satu write membatalkan semuanya. `schoolRepository.softDelete` Supabase gagal tertutup saat provider mengembalikan error.
- Upload menyimpan metadata sekolah, uploader, cabang dan path dalam `school_storage_objects` (migration 051), lalu signed URL hanya diberikan kepada uploader yang tercatat pada sekolah yang sama. Objek lama tanpa metadata tidak diberi signed URL. Bucket check, upload, metadata insert dan sign failure tidak lagi dilaporkan berhasil; upload cloud memakai `upsert: false`. Delete storage tidak mengembalikan sukses untuk objek yang tak ada pada memory test.
- Refresh sesi frontend menampilkan keadaan pemulihan dan pilihan coba lagi/masuk ulang jika error non-401; 401 tetap mengakhiri sesi. Loading berakhir pada request/body timeout yang sudah ditangani di checkpoint 31.

## Bukti

- `npm run build`: lulus setelah perubahan; warning PostCSS dan ukuran bundle tetap ada.
- `npm run test:backend`: 315/315 lulus setelah perubahan audit transaksi dan storage.
- `node --import tsx --test packages/frontend/tests/api-body-timeout.test.ts`: 1/1 lulus.
- Tes HTTP storage/config: 2/2 lulus (akses Teacher ditolak, setting privat tersaring, input/path/owner negatif).
- Tes PostgreSQL disposable: update lokalisasi dan structured setting terbaca kembali; fault injection pada structured setting **dan** audit log membatalkan seluruh perubahan. Migration 051 lulus pada dua database upgrade (50→51). Database kosong baru berhasil menjalankan 001–051 (51 applied, 0 skipped).
- Tidak ada browser operational retest pada checkpoint ini. Cloud storage adapter belum diuji terhadap provider; hasil in-memory tidak dianggap bukti cloud.

## Batas dan release blocker

- Hak berbagi objek antar petugas, kebutuhan membaca objek lama, serta kebijakan cabang untuk dokumen perlu keputusan produk dan mekanisme backfill berbasis bukti. Saat ini signed URL dibatasi uploader. URL awal upload berlaku 24 jam; pembacaan dokumen jangka panjang di frontend perlu alur perpanjangan URL terotorisasi.
- Storage di backend PostgreSQL tanpa adapter object storage menghasilkan error eksplisit; jangan menganggap upload persisten pada mode ini. Tidak ada layanan/provider baru ditambahkan.
- Supabase-only localization masih melakukan beberapa write terpisah; audit atomik pada jalur itu belum ada. Browser refresh/login ulang/restart, 21 repository, 56 halaman, matriks seluruh role, dan workflow lintas modul masih perlu verifikasi.
- P1 keamanan/integritas lain yang tercatat pada checkpoint 31 tetap release blocker sampai diuji. Tidak ada klaim kesiapan komersial atau independent customer acceptance.
