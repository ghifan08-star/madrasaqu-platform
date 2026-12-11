# Checkpoint 52 — Storage, taxonomy, transaksi dan restore lokal

Baseline `f856b2c`, branch `fix/first-customer-uat-corrective`. Perubahan owner/Antigravity tetap tidak disentuh. Tidak ada akses tulis production, push, merge, atau deployment.

## Perbaikan nyata

Browser non-Demo berhasil membuat kategori, tetapi POST subkategori menghasilkan `Not Found`. `CategoriesTypesModule` memakai `/people/categories/:id/subcategories`, sementara backend mendefinisikan `POST /people/subcategories` dengan `category_id` dalam body. Satu pemanggilan frontend diperbaiki. Retest browser membuat subkategori, refresh mempertahankannya; kategori, subkategori, tag dan label hasil browser cocok di PostgreSQL serta API tenant sah, dan tidak muncul untuk tenant asing. Halaman worklist 2–3 kini PASS create/read parsial; 53 halaman lain masih perlu fungsi nyata.

## Transaksi dan data

- PostgreSQL disposable 057: tes integrasi PPDB konversi 1/1, lifecycle aset 1/1, pembayaran/refund 1/1, stok/ledger 3/3, import siswa 1/1, RBAC 3/3. Run RBAC pertama gagal karena dijalankan dari root monorepo padahal child process tes mengimpor path relatif package; run ulang dari `packages/backend` lulus. Role dan akses fiktif dari run gagal dibersihkan dengan UUID terarah di DB disposable.
- Storage mock/HTTP 6/6: bucket privat dan object metadata, signed URL hanya owner/tenant, rollback upload/metadata/sign, role tanpa hak ditolak. Provider Supabase aktif belum diuji. Runtime Render read-only mempunyai `DATABASE_URL`, tetapi tidak mempunyai `SUPABASE_URL`/service role key. Menambahkan kedua key nanti dapat mengaktifkan Storage tanpa mengganti PostgreSQL langsung menurut source, tetapi harus dibuktikan pada provider terisolasi. Tidak ada perubahan env production.
- Dump/restore terkini dari 057 ke `madrasaqu_release_restore_052`: 130 tabel, 939 baris, 57 migration, 9 credential fiktif, 156 permission; checksum isi setiap tabel sama, 0 FK tidak tervalidasi. Clone kedua dikondisikan ke baseline 056 hanya pada DB disposable, migrasi 057 diterapkan kembali; semua tabel bisnis dan daftar migration cocok. Snapshot production representatif tetap perlu gate terpisah.
- `npm run build` PASS; backend 322/322 PASS; frontend 7/7 PASS. Script `release-restore-verify.ts` memeriksa clone dengan guard database lokal eksplisit. Fixture PostgreSQL tetap ada untuk retest berikutnya; server backend/Vite berjalan lokal pada saat checkpoint.

## Kelanjutan terarah

Lanjutkan operasi fungsional 53 halaman dan 21 repository dari matriks existing; gunakan fixture sembilan role dan dua tenant. Prioritaskan permission, isolasi data, dan integritas transaksi. Untuk Storage, owner perlu menyediakan provider staging terisolasi atau akses read-only ke inventaris bucket/objek legacy serta menetapkan aturan sharing/backfill; rincian satu tempat di `Remaining-Release-Blockers.md`. Jangan menganggap tes mock sebagai tes provider aktif.
