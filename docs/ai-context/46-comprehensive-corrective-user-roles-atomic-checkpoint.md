# Checkpoint 16 — penugasan role pengguna atomik, 11 Desember 2026

`updateUserRoles` sebelumnya menghapus seluruh role pengguna lalu menambah role baru satu per satu. Kegagalan pada salah satu role dapat meninggalkan akun tanpa role atau dengan role parsial. Migration additive `055_user_roles_replace_atomic.sql` memvalidasi pengguna, actor, seluruh role, batas tenant, role platform, grant `ALL_SCHOOLS`, dan duplikat sebelum mengganti assignment serta menulis audit dalam satu transaksi. Adapter PostgreSQL langsung dan Supabase memanggil RPC ini; Mode Demo/testing tetap memakai jalur memori.

Bukti lokal:

- Upgrade 055 dari 54 migrasi lulus pada `madrasaqu_corrective_054_clean`; clean migration 001–055 lulus pada `madrasaqu_corrective_055_clean`.
- Tes fungsi PostgreSQL disposable membuktikan assignment sah, penolakan role tenant lain, role platform, duplikat, actor tenant lain, dan rollback assignment/audit ketika insert audit dipaksa gagal. Seluruh fixture tes fungsi di-rollback.
- Tes service PostgreSQL disposable membuktikan penggantian A→B dan readback, sementara duplikat ditolak tanpa menghapus role A. Fixture user, role, dan audit tes dibersihkan.
- Tes RBAC memory terarah 20/20 lulus. `npm run build`, `npm run test:backend` (322/322), dan `git diff --check` lulus.

Batas: adapter Supabase aktif belum diuji terhadap provider. Perubahan akses lokasi pengguna masih memakai clear lalu insert terpisah dan belum atomik. Penilaian self-lockout dan authority di service tetap perlu tes multi-role pada API nyata. Migration 055 belum diterapkan di production. Tidak ada perubahan production atau deployment.
