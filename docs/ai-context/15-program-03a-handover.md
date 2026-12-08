# Program 03A — checkpoint lokal (9 Desember 2026)

Branch `codex/core-module-improvement` dari `main`/`origin/main`/`FETCH_HEAD` `30cc604`. Tidak ada push, merge, deploy, migrasi, grant, atau akses database production. Perubahan lokal Program 02 dan dokumen untracked yang sudah ada dipertahankan.

## Hasil menurut kategori

| Kategori | Temuan / tindakan |
|---|---|
| Sudah berfungsi — pertahankan | `ClassSectionSetupModule`, `SubjectGroupsModule`, `CategorizedSettingsModule`, master siswa/staf, penugasan guru, API akademik, dan permission Program 02 tetap digunakan. |
| Belum terhubung — selesai | `AcademicSessionsModule` dihubungkan ke `AppShell` dan menu akademik dengan permission `academic_sessions.view`. Tidak ada grant baru. |
| Bug terbukti — diperbaiki | Tahun Ajaran tidak bisa dibuka dari sidebar meski komponen dan API tersedia. Jalur menu → tab → layar kini terlihat pada QA lokal. |
| Membutuhkan keputusan bisnis | Layar pengaturan akademik menyebut sesi otomatis menurut bulan, sedangkan layar Tahun Ajaran menyediakan CRUD dan penetapan sesi aktif. Tentukan sumber otoritatif siklus dan model semester sebelum menyatukan keduanya atau mengubah schema. |
| Di luar scope — tunda | Tiga file layar paralel yang belum dipetakan, billing/entitlement, dan refactor infrastruktur. |

## QA dan batas bukti

- `npm run build` lulus untuk backend dan frontend; warning PostCSS dan ukuran chunk Vite tetap ada.
- `npm run test:backend` gagal memulai karena `tsx` IPC `EPERM` di sandbox. Jalur Node setara dengan izin loopback lulus penuh (`NODE_ENV=test node --import tsx --test --test-reporter=dot tests/**/*.test.ts`, exit 0). Tes terarah akademik/auth lulus 37/37 pada 3 suites. Percobaan suite penuh tanpa izin loopback gagal pada listener `EPERM`; hasil yang dicatat sebagai lulus adalah run dengan izin loopback.
- Browser lokal `127.0.0.1:5173` memakai Mode Demo. Menu Tahun Ajaran terbuka, menampilkan dua sesi fiktif dan sesi berjalan; kelas–rombel, kelompok mapel, dan profil lembaga terbuka. Kelas–rombel dan kelompok mapel tampil kosong pada data Demo saat QA; ini belum membuktikan bug backend atau data production. Tidak ada mutasi data dilakukan.
- Seed memory lokal: `siswa.26271001` memiliki tepat satu user, satu credential aktif, relasi user–credential benar, dan School ID `MAK-ALH-001` cocok dengan cabang. `AUTH_FAILED` production (`User ID not found for this School ID.`) terjadi sebelum cek password. Penyebab production masih dapat berupa School ID yang dimasukkan berbeda, credential/fixture tidak tersedia pada database production, atau relasi production; pemeriksaan baca-saja oleh Antigravity diperlukan. Jangan melonggarkan auth atau membuat credential production berdasarkan seed memory.

## Handover Antigravity

Review diff, uji akun berizin `academic_sessions.view` dan akun tanpa izin pada environment integrasi, cek konsistensi sesi otomatis vs manual, serta periksa akun siswa production secara baca-saja bila owner mengizinkan akses operasional. Risiko residual Program 02 tetap: restore penuh dengan `supabase_vault` belum teruji dan rotasi JWT/reset password non-demo sebelum pelanggan nyata; lihat dokumen 13. Migrasi 001–035, API contract, tenant/branch scope, RBAC dan data Demo tidak diubah.

Batch berikutnya: setelah keputusan siklus/semester, satukan pengalaman pengaturan akademik yang kini paralel dan beri tes browser role positif/negatif; lanjutkan peningkatan master data yang terbukti memiliki gap bisnis, tanpa mengulang audit sistem.
