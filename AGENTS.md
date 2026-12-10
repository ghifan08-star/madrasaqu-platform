# Panduan kerja Codex — Madrasaqu Platform

## Identitas proyek

Madrasaqu adalah SaaS manajemen pendidikan Indonesia untuk sekolah, madrasah, yayasan, pesantren, dan lembaga pendidikan. Repository ini adalah aplikasi platform operasional; situs pemasaran `madrasaqu-landing` adalah repository terpisah. Produk menggunakan monorepo npm dengan `packages/backend` (Express/TypeScript) dan `packages/frontend` (React/Vite/TypeScript).

## Mulai bekerja

1. Periksa `git status --short --branch` dan pertahankan semua perubahan lokal, termasuk file untracked. Jangan membersihkan atau menimpa perubahan Antigravity/pemilik.
2. Baca `GEMINI.md`, `docs/ai-context/HANDOVER.md`, `docs/ai-context/README.md`, lalu dokumen konteks 01–12 sesuai bagian yang relevan. Dokumen 12 menetapkan tahap produk/demo dan kebijakan mempertahankan seed/fixture; baca juga `docs/product/` saat melanjutkan audit kesiapan modul.
3. Cocokkan dokumentasi dengan source saat ini. Dokumen lama bukan bukti bahwa perilaku masih sama; gunakan status verifikasi dalam dokumen 07–08.
4. Untuk UI, ikuti aturan lokal `.agent/skills/ui-ux-pro-max/`, `.agent/skills/ui-styling/`, dan `.agents/skills/modern-web-guidance/`. Periksa instruksi skill yang relevan sebelum perubahan; jangan menjalankan skrip skill tanpa membaca, menilai keamanan, dan memastikan kompatibilitasnya.

## Batasan proyek yang wajib dijaga

- **Portabilitas vendor:** Preserve, Improve, Extend. Utamakan PostgreSQL standar, konfigurasi melalui environment variables, kontrak API yang independen, dan adapter untuk integrasi eksternal. Catat dependensi Supabase/Render yang sudah ada; hindari ketergantungan baru tanpa kebutuhan bisnis. Jangan migrasi hosting atau refactor infrastruktur dalam Program 03A.

- Jangan memindahkan atau memecah monorepo.
- Jangan mengubah migrasi/schema inti 001–024 atau kontrak API terdaftar tanpa izin eksplisit pemilik.
- Jangan hardcode rahasia, kredensial, atau URL deployment. Jangan membaca, menyalin, atau mengungkap nilai `.env`/GitHub Secrets.
- Jaga batas tenant sekolah dan cabang, backend authorization, API client/header, `usePermission`, dan konteks workspace.
- Global platform Super Admin harus tetap dibedakan dari administrator tertinggi di sebuah sekolah. Jangan memperluas privilege berdasarkan nama role secara umum tanpa menelusuri sumber konteks backend dan test isolasi tenant.
- Pertahankan istilah pendidikan Indonesia dan format Rupiah dari `packages/frontend/src/utils/currency.ts` (termasuk non-breaking space).
- Desain yang ada memakai Clean White Card UI, aksen biru, tema light/dark, sidebar/header floating, dan workspace berbasis tab. Jangan merombak gaya/arsitektur tanpa tujuan produk yang jelas.
- Sidebar utama desktop wajib menggunakan flex push layout: collapsed 76 px, expanded 256 px; hover menyesuaikan lebar flex sidebar sehingga Header, workspace tabs, dan konten bergeser/menyusut bersama. Jangan gunakan panel overlay/absolute di desktop. Pertahankan panah toggle, jeda tutup singkat, drawer mobile, dan reduced-motion.
- Antigravity tetap menjadi partner. Jangan menghapus atau mengubah konfigurasi Antigravity (`GEMINI.md`, `.agent/`, `.agents/`) tanpa permintaan.

## Alur pengembangan

Sebelum implementasi: pahami tujuan bisnis, telusuri pola dan kontrak yang sudah ada, catat file/API/schema terdampak, nilai risiko tenant/security, lalu pilih perubahan terkecil yang konsisten. Periksa perubahan lokal dan perubahan agent lain sebelum menyunting file yang sama.

Pilih kedalaman kerja menurut risiko: **FAST MODE** untuk revisi visual sederhana (pemeriksaan terfokus dan tes relevan); **STANDARD MODE** untuk fitur/integrasi (dependency, perubahan kecil, tes dan regresi relevan); **DEEP MODE** untuk auth, tenant/cabang, database, transaksi dan keamanan (threat/impact analysis, tes negatif dan kegagalan, regresi, dokumentasi). Panjang prompt bukan penentu mode. Selalu cek fungsi yang sudah ada, tentukan scope dan acceptance criteria, lalu laporkan bukti serta keterbatasan. Pekerjaan visual harus tetap menjaga keputusan sidebar push layout. Persetujuan owner diperlukan untuk perubahan business logic material, kontrak API, migrasi berisiko, biaya provider, atau production; keputusan teknis kecil yang sudah dalam scope dikelola mandiri.

Verifikasi yang ditetapkan repository: `npm run build` dan `npm run test:backend`; pilih tes terarah ketika sesuai, lalu jalankan pemeriksaan relevan yang lebih luas. Jangan mengklaim test/build lulus jika tidak dijalankan. Sebelum perubahan yang akan digabung atau dirilis, review diff serta dampak database, API, aksesibilitas, dan tenant.

**Standar wajib pengujian pengelolaan data (Program 04):** Uji alur simpan memakai akun operasional non-Demo, backend lokal, dan PostgreSQL lokal terisolasi. Mode Demo hanya bukti simulasi UI/UX, bukan bukti persistence. Gunakan fixture fiktif, pertahankan data existing, larang akses/tulis database production. Pisahkan bukti browser, HTTP/API, PostgreSQL, dan Demo; verifikasi refresh serta login ulang sebelum mengklaim data tersimpan.

## Kolaborasi dan dokumentasi

- Hindari konflik dengan Antigravity; gunakan koordinasi atau branch/worktree terpisah bila dua agent mengubah area yang sama.
- Jangan melakukan operasi Git destruktif. Jangan commit/push ke `main`, menjalankan deployment, mengubah data/config production, atau menghapus data tanpa instruksi/persetujuan eksplisit.
- GitHub CLI terhubung ke macOS Keychain melalui `/opt/homebrew/bin/gh`; di sandbox Codex konfigurasi/Keychain dapat terblokir. Untuk operasi GitHub yang memerlukan akses tersebut, gunakan mekanisme izin eksekusi di luar sandbox dengan PATH Homebrew. Jangan menyalin token atau membuat token baru jika credential tersebut masih valid.
- Push/merge ke `main` memicu workflow frontend Hostinger. Konfigurasi Render terakhir dikonfirmasi owner/dashboard: service backend `madrasaqu-platform` terhubung ke branch `main`, Auto-Deploy `On Commit`, tetapi Root Directory adalah `packages/backend` dan build filters kosong. Render hanya auto-deploy jika perubahan menyentuh path di bawah Root Directory; perubahan `packages/frontend` saja tidak memicu backend deploy. Verifikasi diff release dan status Deploys tetap diperlukan. Perlakukan `workflow_dispatch` sebagai deployment frontend sungguhan.
- Release Codex sidebar 8 Desember 2026: commit `b1ca846` adalah `main` dan frontend terverifikasi live di Hostinger; Render tidak deploy ulang dan tetap pada backend commit `6516169`. Lihat bagian release di dokumen 07 dan 09 untuk hasil QA serta batas mobile.
- Owner kemudian menolak overlay desktop dari `b1ca846`; pemulihan push layout, perubahan responsif Header, hasil QA, dan commit/release revisinya dicatat di `docs/ai-context/11-sidebar-push-layout-decision.md` serta bagian terbaru dokumen 09. Keputusan permanen: workspace terdorong oleh lebar sidebar, jangan kembalikan overlay.
- Dokumentasi lama yang menyebut status Render Auto-Deploy belum diketahui telah diperbarui oleh konfigurasi owner dan pemeriksaan dashboard 8 Desember 2026. Rujuk `docs/ai-context/09-deployment-readiness-and-runbook.md` dan `10-antigravity-deployment-handover.md`; bila owner mengubah dashboard, perbarui catatan ini.
- GitHub API terakhir menunjukkan permission akun repo `admin/push`, tetapi branch protection/rulesets tidak dapat diperiksa pada private repo dengan plan saat ini. Jangan menganggap review gate tersedia.
- Catat keputusan yang berdampak lintas agent di `docs/ai-context/`; perbarui hanya dokumen yang relevan dan jangan menggandakan informasi yang sudah akurat.
- Laporan harus berbahasa Indonesia, menyebut bukti verifikasi, risiko, keterbatasan, dan bagian yang membutuhkan akses/persetujuan.

## Rujukan

- `docs/ai-context/07-implementation-verification.md`: arsitektur dan perilaku source yang telah dicocokkan.
- `docs/ai-context/08-audit-register-and-checklists.md`: register observasi/risiko, batas bukti, dan checklist kerja.
- `docs/ai-context/09-deployment-readiness-and-runbook.md`: status kesiapan terverifikasi, prosedur release, production check, migration, troubleshooting, dan rollback.
- `docs/ai-context/11-sidebar-push-layout-decision.md`: keputusan lintas-agent serta checklist perilaku sidebar push layout.
- `docs/ai-context/10-antigravity-deployment-handover.md`: rincian transfer credential GitHub/Hostinger/Render/Supabase; verifikasi dashboard tetap harus dibedakan dari riwayat/dokumentasi.
- `docs/ai-context/06-deployment-rules-and-gaps.md`: workflow dan batas akses deployment.

## Standar Lokalisasi Indonesia

- Untuk teks pengguna, placeholder, Rupiah, tanggal, istilah pendidikan, dan identitas Madrasaqu, ikuti `docs/product/INDONESIAN_LOCALIZATION_STANDARD.md` serta `docs/product/LOCALIZATION_GLOSSARY.md`.
- Nilai awal formulir yang tersimpan, default provisioning, pajak, zona waktu, dan skala penilaian adalah perilaku produk. Catat temuan dan minta keputusan owner sebelum mengubahnya; lihat `docs/product/LOCALIZATION_AUDIT_REGISTER.md`.
