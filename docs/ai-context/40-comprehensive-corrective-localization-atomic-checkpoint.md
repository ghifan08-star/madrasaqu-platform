# Checkpoint 10 — lokalisasi atomik pada adapter Supabase, 11 Desember 2026

Pembaruan lokalisasi sekolah pada adapter Supabase sebelumnya menulis `schools`, `school_settings`, dan `audit_logs` secara terpisah. Kegagalan pada langkah kedua atau ketiga dapat meninggalkan pengaturan parsial. Migration additive `052_school_localization_atomic.sql` menyediakan RPC backend-only yang mengunci sekolah, memvalidasi actor dan nama field, lalu melakukan ketiga penulisan dalam satu transaksi PostgreSQL. `ConfigService` memanggil RPC ini saat adapter Supabase aktif; adapter PostgreSQL langsung tetap memakai transaksi repository, sedangkan Mode Demo tetap memakai memory engine.

Bukti lokal:

- Clean migration 001–052 lulus pada `madrasaqu_corrective_052_clean`; upgrade 052 dari 51 migrasi lulus pada `madrasaqu_audit`. Keduanya database PostgreSQL disposable lokal.
- Tes RPC pada `madrasaqu_corrective_clean` memverifikasi school/settings/audit readback, penolakan actor lintas sekolah, penolakan field tak didukung, dan rollback school/settings/audit ketika insert audit sengaja dibuat gagal. Seluruh perubahan tes dibungkus transaksi dan di-rollback.
- ACL fungsi pada clean database hanya memberi `EXECUTE` kepada pemilik fungsi; migration memberi grant `service_role` secara kondisional jika role itu tersedia. `PUBLIC`, `anon`, dan `authenticated` dicabut.
- `npm run build` lulus. `npm run test:backend` lulus 320/320. `git diff --check` lulus.

Belum ada uji adapter terhadap layanan Supabase aktif atau uji browser formulir lokalisasi. Migration 052 belum dijalankan di production; jalur Supabase baru memerlukan migration tersebut saat release. Perubahan nilai default lokalisasi dan kebijakan bisnis tetap di luar checkpoint ini. Tidak ada perubahan production atau deployment.
