# Checkpoint 18 — pembuatan role dan grant awal atomik, 11 Desember 2026

Pembuatan role sebelumnya menulis role, setiap grant awal, dan audit secara terpisah. Kegagalan grant atau audit dapat meninggalkan role parsial. Migration additive `057_role_create_with_grants_atomic.sql` menyatukan ketiganya dalam satu transaksi PostgreSQL. Fungsi memvalidasi actor dan tenant, permission dan data scope, menolak grant duplikat dan cakupan `ALL_SCHOOLS` pada role sekolah, serta mengunci kode role untuk mencegah race. Eksekusi fungsi dicabut dari `PUBLIC`, `anon`, dan `authenticated`; `service_role` mendapat grant kondisional. Service memakai RPC yang sama pada PostgreSQL langsung dan adapter Supabase; Mode Demo/testing tetap memakai engine memori.

Bukti lokal:

- Upgrade 056→057 lulus pada PostgreSQL disposable `madrasaqu_corrective_056_clean`; clean migration 001–057 lulus pada `madrasaqu_corrective_057_clean`.
- Tes RPC PostgreSQL memverifikasi role/grant/audit dalam satu transaksi, penolakan kode duplikat, grant duplikat, actor lintas tenant, role global oleh actor sekolah, scope global pada role sekolah, dan rollback saat audit dipaksa gagal.
- Tes service PostgreSQL memverifikasi readback role/grant/audit serta penolakan grant awal duplikat tanpa meninggalkan role.
- `npm run build`, `npm run test:backend` (322/322), dan `git diff --check` lulus.

Batas: RPC pada provider Supabase aktif belum diuji. Grant/revoke satuan dan perubahan metadata role belum disatukan dengan audit dalam satu transaksi; perlakukan sebagai backlog terpisah. Migrasi 057 belum diterapkan di production. Tidak ada perubahan production atau deployment.
