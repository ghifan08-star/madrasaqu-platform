# Checkpoint 15 — penggantian grant role atomik, 11 Desember 2026

`setRolePermissionsBulk` sebelumnya menghapus seluruh grant role lalu menambahkan grant satu per satu dan menulis audit secara terpisah. Kegagalan di tengah proses dapat meninggalkan role dengan izin parsial. Migration additive `054_role_permissions_replace_atomic.sql` mengganti seluruh grant dan menulis audit dalam satu transaksi PostgreSQL. Fungsi memvalidasi role, actor yang berada pada tenant role atau platform owner, permission, scope, duplikat, dan larangan `ALL_SCHOOLS` untuk role sekolah. Adapter PostgreSQL langsung dan Supabase memanggil fungsi yang sama; Mode Demo/testing mempertahankan jalur memori.

Bukti lokal:

- Upgrade 054 dari 53 migrasi lulus pada `madrasaqu_corrective_053_final`; clean migration 001–054 lulus pada `madrasaqu_corrective_054_clean`.
- Tes RPC PostgreSQL disposable membuktikan penggantian grant, audit readback, dan preservasi grant lama saat scope global, permission tidak ada, actor tenant lain, duplikat, atau insert audit gagal. Seluruh fixture tes RPC di-rollback.
- Tes service PostgreSQL disposable membuktikan write/readback melalui service dan prior grant/audit tetap saat duplikat ditolak; fixture dibersihkan.
- ACL fungsi mencabut `PUBLIC` dan memberi `EXECUTE` kepada `service_role` secara kondisional bila role tersedia. `npm run build`, `npm run test:backend` (322/322), serta `git diff --check` lulus.

Batas: adapter Supabase aktif belum diuji terhadap provider. Jalur grant satuan, revoke, assignment user role, dan lokasi masih memakai operasi terpisah; belum boleh disimpulkan seluruh RBAC transaction integrity selesai. Migration 054 belum diterapkan di production. Tidak ada perubahan production atau deployment.
