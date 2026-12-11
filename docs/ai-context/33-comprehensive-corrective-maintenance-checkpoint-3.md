# Checkpoint 3 — persistence pengguna dan cabang, 11 Desember 2026

Lanjutan dari checkpoint 31–32 pada branch `fix/first-customer-uat-corrective`. Perubahan ini belum merupakan verifikasi seluruh 21 repository atau seluruh workflow. Tidak ada perubahan production.

## Temuan dan perbaikan

- `user.repository` pada jalur Supabase sebelumnya memakai fixture memori saat daftar cloud kosong atau create gagal. Update dan archive dapat meneruskan write memori meski write cloud gagal. Jalur tersebut kini mengembalikan hasil cloud yang sesungguhnya atau error. Lookup username/email/ID tetap terikat tenant; lookup email pada mode tes memori juga divalidasi terhadap `school_id`.
- `location.repository` sebelumnya mengembalikan fixture memori jika query/create/update/archive Supabase gagal. Seluruh tujuh operasi utama sekarang gagal tertutup; hasil kosong tetap kosong. Archive mengembalikan `false` bila tidak ada baris yang diperbarui. `school.repository` archive dan `credentials.repository` delete juga tidak lagi menyatakan sukses untuk ID yang tidak ditemukan.
- Fungsi `generateSchoolIdCode` pada location repository masih memory-only tetapi tidak memiliki pemanggil saat ini. Ini dicatat sebagai potensi penomoran bila kelak dipakai; belum diubah sebagai business logic.

## Verifikasi dan batas

- Tes PostgreSQL disposable `corrective-location-postgres.integration.ts`: create, read, filter tenant, update, readback SQL, archive, dan missing ID lulus; fixture dihapus.
- Tes memori `corrective-user-tenant.test.ts`: lookup email tenant salah ditolak, tenant benar diterima.
- `npm run build` lulus setelah perubahan; warning PostCSS dan ukuran bundle tetap ada. `npm run test:backend` lulus 316/316. `git diff --check` lulus.
- Jalur Supabase cloud belum diuji dengan adapter mock/provider. PostgreSQL dan memori bukan bukti bahwa adapter Supabase pasti benar. Pemeriksaan operasi repository lain, transaksi multi-record, readback setelah restart, serta pengujian browser masih terbuka.
