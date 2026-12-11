# Checkpoint 17 — akses cabang pengguna atomik, 11 Desember 2026

`updateUserLocationAccess` sebelumnya menghapus semua akses cabang lalu menambahkan lokasi baru satu per satu. Kegagalan setelah penghapusan dapat meninggalkan akses parsial. Service kini memeriksa tenant pengguna, keunikan daftar lokasi, dan setiap lokasi sebelum menulis; guard self-scope tetap didahulukan agar penolakan yang spesifik tidak berubah. Migration additive `056_user_location_access_replace_atomic.sql` mengunci pengguna, memvalidasi actor/lokasi/tenant, mengganti seluruh akses cabang, menetapkan lokasi pertama sebagai primary, dan menulis audit dalam satu transaksi. Adapter PostgreSQL langsung dan Supabase memakai RPC; Mode Demo/testing tetap memakai memori.

Bukti lokal:

- Upgrade 056 dari 55 migrasi lulus pada `madrasaqu_corrective_055_clean`; clean migration 001–056 lulus pada `madrasaqu_corrective_056_clean`.
- Tes RPC PostgreSQL disposable memverifikasi primary, penolakan lokasi tenant lain, duplikat, actor tenant lain, dan rollback akses/audit ketika insert audit dipaksa gagal. Fixture tes RPC di-rollback.
- Tes service PostgreSQL disposable memverifikasi write/readback, penolakan lokasi tenant lain tanpa kehilangan akses lama, dan perubahan urutan primary. Fixture user/audit dibersihkan.
- Tes keamanan akses memory 36/36 lulus setelah urutan guard self-scope diperbaiki. `npm run build`, `npm run test:backend` (322/322), dan `git diff --check` lulus. ACL fungsi mencabut `PUBLIC`; grant `service_role` diberikan kondisional.

Batas: adapter Supabase aktif belum diuji terhadap provider. Operasi grant/revoke satuan dan pembuatan role dengan grant awal masih memerlukan peninjauan transaksi tersendiri. Migration 056 belum diterapkan di production. Tidak ada perubahan production atau deployment.
