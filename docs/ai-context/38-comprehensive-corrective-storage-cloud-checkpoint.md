# Checkpoint 8 — adapter storage cloud mock, 11 Desember 2026

`StorageService` sekarang menerima client cloud terisolasi untuk pengujian tanpa koneksi provider. Jalur production tetap mengambil client Supabase yang sama. Empat tes mock lulus: upload dan metadata pemilik berhasil; signed URL ditolak untuk uploader lain, tenant lain, serta path tanpa metadata; kegagalan upload, pencatatan metadata, dan pembuatan signed URL tidak mengembalikan sukses. Pada kegagalan metadata/sign, uji memastikan objek dan metadata mock dibersihkan.

`npm run build` dan `npm run test:backend` lulus (320/320). `git diff --check` lulus.

**Batas bukti:** Ini pengujian adapter mock, bukan pengujian Supabase Storage live. Kegagalan cleanup provider sendiri dan URL awal 24 jam masih perlu penanganan, termasuk pembacaan dokumen lama dan mekanisme pembaruan URL di frontend. Migration 051 menolak akses objek lama tanpa metadata sampai kebijakan owner dan backfill berbasis bukti ditentukan. Tidak ada perubahan production.
