# Panduan Onboarding OpenAI Codex (`HANDOVER.md`)

## Checkpoint Program 03B — 9 Desember 2026

Lanjutkan dari [handover 03B](./16-program-03b-handover.md) pada branch `codex/core-module-improvement`. Konversi PPDB memory kini memakai kata sandi yang benar-benar diberikan untuk login siswa; fallback credential di master siswa dihapus. QA lokal dan konflik aktivasi sesi yang ditemukan dicatat di sana. Rilis gabungan 03A/03B menunggu integration review Antigravity dan keputusan sesi; tidak ada push/merge/deploy.

## Checkpoint Program 03A — 9 Desember 2026

Branch `codex/core-module-improvement` dibuat dari `30cc604` setelah `main`, `origin/main`, dan `FETCH_HEAD` cocok. Navigasi Tahun Ajaran kini mengarah ke modul/API existing; tiga prioritas lain memakai jalur aktif existing. Standar portabilitas vendor dicatat di `AGENTS.md`, `GEMINI.md`, dan dokumen arsitektur 02. Bukti, batas QA, investigasi akun fiktif, dan pekerjaan lanjutan ada di `15-program-03a-handover.md`. Perubahan/dokumen lokal lama tetap dipertahankan. Jangan push/merge/deploy; Antigravity menangani review integrasi.

Selamat bergabung sebagai partner pengembangan proyek **Madrasaqu**! Dokumen ini dirancang agar **OpenAI Codex** dapat langsung memahami konteks, batasan, dan cara kerja proyek `madrasaqu-platform` tanpa mengulang kesalahan masa lalu atau menimpa keputusan arsitektur yang sudah mapan.

> **Catatan Kolaborasi:** Antigravity tetap aktif digunakan berdampingan dengan Codex. Selalu jaga konsistensi dengan aturan di `GEMINI.md` dan dokumentasi di folder `docs/ai-context/`.

---

## 1. Baca Wajib Sebelum Mulai Ngoding (Urutan Prioritas)

1. `GEMINI.md` — Aturan wajib sistem yang mengikat seluruh perubahan kode.
2. `docs/ai-context/01-business-context.md` — Visi bisnis, terminologi pendidikan Indonesia, preferensi pemilik, dan relasi dengan `madrasaqu-landing`.
3. `docs/ai-context/02-architecture-and-tech.md` — Peta arsitektur monorepo, konteks frontend inti, dan batas isolasi tenant backend.
4. `docs/ai-context/03-development-history-and-decisions.md` — Daftar keputusan, bug historis, dan **pendekatan yang pernah gagal** (wajib dibaca sebelum menyentuh auth atau `WorkspaceContext`).
5. `docs/ai-context/12-product-stage-and-demo-data-policy.md` — Klarifikasi pemilik: produk masih demo/presentasi, data fiktif harus dipertahankan, dan aturan mengklasifikasikan kesiapan tenant aktual.
6. Untuk melanjutkan audit produk, baca `docs/ai-context/05-features-and-roadmap.md` (roadmap empat phase pemilik), lalu `docs/product/FEATURE_INVENTORY.md`, `MODULE_READINESS_MATRIX.md`, `FEATURE_GAP_ANALYSIS.md`, `AI_INTEGRATION_OPPORTUNITIES.md`, dan `DEVELOPMENT_BACKLOG.md`; ikuti status checkpoint dan jangan mengulang pekerjaan yang sudah tercatat.
7. Jika tugas menyentuh UI/UX: baca `.agent/skills/ui-ux-pro-max/SKILL.md`, `.agent/skills/ui-styling/references/tailwind-responsive.md`, dan `.agents/skills/modern-web-guidance/SKILL.md`.

---

## 2. Aturan Emas & Batasan Keras (Jangan Dilanggar)

1. **Pertahankan Struktur Monorepo:** Jangan memindahkan atau memecah `packages/frontend` dan `packages/backend`.
2. **Jangan Ubah Skema DB Inti (`001`–`024`) & Kontrak API:** Kecuali ada izin eksplisit dari pemilik proyek, dilarang mengubah migrasi inti maupun endpoint backend yang sudah terdaftar.
3. **Zero Hardcoded Secrets/URLs:** Semua kredensial, JWT secret, koneksi DB, dan URL API wajib melalui `.env` / `import.meta.env` (siap migrasi ke Google Cloud Platform). Jangan pernah menampilkan kredensial demo atau autofill akun di `LoginScreen.tsx`.
4. **Jaga 3 Modul Inti Frontend:**
   - `packages/frontend/src/api/client.ts` (auth header + branch header + interceptor Mode Demo)
   - `packages/frontend/src/hooks/` / `usePermission` (RBAC permission check)
   - `packages/frontend/src/context/WorkspaceContext.tsx` (pertahankan `MAX_WORKSPACE_TABS = 10;` — dicek oleh unit test!)
5. **Jaga Kontrak Auth & Isolasi Tenant:**
   - Jangan melonggarkan pengecekan `isSuperAdmin` di `packages/backend/src/services/auth.service.ts` (hanya `ghifan.superadmin` / `SUPER_ADMIN` tanpa `school_id`).
   - Jangan mengubah pesan error `"School ID is incorrect."` untuk user reguler.
6. **Lokalisasi Indonesia & Mata Uang:**
   - Gunakan istilah: *Siswa, Guru & Staf, Kelas & Rombel, SPP & Keuangan, PPDB, Absensi & Presensi, Rapor & Nilai, Profil Lembaga/Yayasan*.
   - Gunakan `useCurrency()` / `formatCurrency()` dari `packages/frontend/src/utils/currency.ts` (selalu gunakan `\u00A0` agar `Rp ` tidak patah baris).
7. **Deployment Otomatis:** Setiap push ke `main` langsung memicu `.github/workflows/deploy-frontend.yml` yang membangun frontend dan mengunggah `dist/` via FTP ke Hostinger (`https://madrasaquu.lulusinkuy.com/`). **Jangan push ke `main` sebelum build dan test lulus 100%.**

---

## 3. Peta File Kritis yang Sering Disentuh

| Area | File Utama |
| :--- | :--- |
| **Autentikasi Login UI** | `packages/frontend/src/components/auth/LoginScreen.tsx` |
| **Layout & Navigasi** | `packages/frontend/src/components/layout/AppShell.tsx`, `Sidebar.tsx`, `Header.tsx`, `DemoModeBanner.tsx` |
| **State Global Frontend** | `packages/frontend/src/context/AuthContext.tsx`, `WorkspaceContext.tsx`, `ThemeContext.tsx` |
| **API & Demo Sandbox** | `packages/frontend/src/api/client.ts`, `packages/frontend/src/demo/demoSandbox.ts` |
| **Tata Kelola SaaS (Super Admin)** | `packages/frontend/src/modules/schools/SchoolsModule.tsx` |
| **Format Rupiah** | `packages/frontend/src/utils/currency.ts` |
| **Backend Entry & Auth** | `packages/backend/src/app.ts`, `src/config/env.ts`, `src/routes/auth.routes.ts`, `src/services/auth.service.ts` |
| **CI/CD Hostinger** | `.github/workflows/deploy-frontend.yml`, `packages/frontend/public/.htaccess` |

---

## 4. Perintah Pengembangan & Verifikasi Standar

Jalankan dari root proyek (`/Users/wakhidd/Documents/Projects/madrasaqu-platform`):

```bash
# Menjalankan server pengembangan lokal
npm run dev:backend     # http://localhost:4000 (In-Memory jika DATABASE_URL kosong, atau PostgreSQL/Supabase)
npm run dev:frontend    # http://localhost:5173 (proxy /api -> 127.0.0.1:4000)

# Verifikasi wajib sebelum selesai / commit
npm run build           # Build backend (tsc) + frontend (tsc && vite build)
npm run test:backend    # 236 unit & integration tests (28 suites)
```

---

## 5. Status Workspace Saat Handover

- **Branch aktif:** `main` (sinkron dengan `origin/main` di commit `f86d20f`).
- **Environment lokal:** Node.js, npm, GitHub CLI (`gh`), dan `node_modules` sudah terpasang lengkap; `npm run build` dan `npm run test:backend` (236/236) terverifikasi lulus.
- **Perhatian khusus:** Hindari menjalankan `start.sh` karena masih berisi konfigurasi lama; gunakan `npm run dev:backend` dan `npm run dev:frontend`.

## 6. Checkpoint Audit Produk Phase 1 (8 Desember 2026)

Phase 1 adalah audit menyeluruh; batch/subphase adalah detail internal, bukan checkpoint yang membutuhkan prompt/approval terpisah. Empat phase produk utama: (1) audit dan evaluasi menyeluruh; (2) penyempurnaan sistem dan fitur baru; (3) AI Assistant/AI Agent; (4) komersialisasi dan production readiness. Phase 1 masih **berlangsung**; jangan membuat klaim audit final dan jangan mengimplementasikan temuan.

Batch 1 inventaris awal selesai. Batch 2 telah menelusuri dashboard, lima router sensitif, middleware auth/tenant/permission, layanan pembayaran/refund, serta deklarasi RLS SQL secara statis. Temuan penting dan batas buktinya ada di `docs/ai-context/08-audit-register-and-checklists.md` V-14–V-19 dan backlog AUD-004/005/017/018. Targeted test `auth-school-id.test.ts` + `tenant-isolation.test.ts` lulus 21/21 pada in-memory. Uji lokal middleware `ONE_LOCATION` membuktikan query `location_id` cabang lain diteruskan sedangkan `locationId` ditolak 403; endpoint penuh belum diuji. PostgreSQL, RLS/grants efektif, dan data production belum diuji. `docs/product/MASTER_AUDIT_REPORT.md` kini adalah laporan **audit prioritas** dengan batas eksplisit; audit menyeluruh dan production readiness belum selesai. `MASTER_PRODUCT_ROADMAP.md` memuat 12 program dan `SECURITY_BACKEND_IMPLEMENTATION_PLAN.md` memuat rencana Phase 2 tanpa izin implementasi.

Lanjutkan tanpa onboarding ulang: (a) verifikasi jalur branch scope/permission per endpoint dan buat/eksekusi targeted tests lokal aman yang ada tanpa mengubah source; (b) petakan route/service/repo/schema dan transaksi domain lain, mulai dari PPDB/onboarding, akademik/nilai, inventory/assets; (c) rekonsiliasi constraints, RLS, dan migrasi secara statis; (d) lanjutkan UI-to-API action trace semua modul. Pertahankan migration 001–024 dan data demo; akses/config/DB production tidak termasuk izin audit ini. Perbarui matrix/backlog/register dan checkpoint ini ketika bukti baru terkumpul.

## Checkpoint aktif Program 02 — 8 Desember 2026

Instruksi owner terbaru menyetujui implementasi lokal Security & Backend Improvement, menggantikan batas audit-only pada bagian 6 untuk program ini. Branch `codex/security-backend-improvement`; source dan tes berubah tanpa commit/push/deploy. Seluruh untracked audit/AGENTS awal tetap dipertahankan.

Baca [checkpoint implementasi](../product/SECURITY_BACKEND_IMPLEMENTATION_PLAN.md#checkpoint-implementasi--8-desember-2026) sebelum melanjutkan; jangan ulang onboarding/audit menyeluruh. Perbaikan auth/config/session, header/alias tenant-cabang, transport guard terpilih, flag frontend dan validasi keuangan sudah ada. **Program belum selesai; release tertutup.**

Prioritas berikut: (1) persistence read/write role/membership/permission ke storage authoritative, bukan fixture memory; (2) matriks capability lima router dan class/ownership dengan keputusan bisnis owner; (3) unit kerja financial melalui adapter database yang sama + disposable PostgreSQL, fault injection/retry/concurrency; (4) transport relasi/batch dan inventory/assets/PPDB; (5) effective RLS/grants dan QA browser demo. Tidak mengedit migration 001–024, menghapus data demo, atau deploy. Frontend platform sekarang mengikuti `is_super_admin` server; predicate alias global backend masih perlu migrasi identitas resmi yang aman.

## Kelanjutan RBAC lokal — 8 Desember 2026

PostgreSQL 17 lokal terisolasi dan adapter RBAC cloud baca/tulis telah diimplementasikan pada branch aktif. Tes integrasi ada di `packages/backend/tests/rbac-postgres.integration.ts`, runner aman `run-rbac-postgres-local.py`. Lihat checkpoint terbaru pada plan Program 02. Mode test biasa tetap memory; cloud gagal tertutup. Permission lima router, transaksi dan RLS tetap scope sesi berikutnya.

## Handover final Program 02 — 8 Desember 2026

Source Program 02 dicatat pada commit lokal `c604623` di branch `codex/security-backend-improvement`. Status bukti, migrasi 025–034, backup/restore, orphan snapshot, mapping permission, blocker release, dan instruksi Antigravity ada di [13-program-02-release-handover.md](./13-program-02-release-handover.md). Dokumen tersebut menjadi checkpoint terbaru; Supabase production dan deployment tetap belum disetujui atau diubah.


## Checkpoint enforcement — 8 Desember 2026

Status terbaru menggantikan catatan lama bahwa lima router belum memiliki catalog/guard: **FIXED pada source, PARTIALLY VERIFIED secara keseluruhan**. Catalog 025/026 dan guard untuk 82 route tersedia; tidak ada grant sensitif otomatis untuk role operasional. Regresi 271 tes/28 suites dan build frontend/backend lulus; 3 tes PostgreSQL RBAC/HTTP lulus. Bukti, matriks assignment owner, keterbatasan scope dan release/rollback ada pada [checkpoint aktif Program 02](../product/SECURITY_BACKEND_IMPLEMENTATION_PLAN.md#checkpoint-aktif--enforcement-lima-domain-8-desember-2026).

AUD-002/AUD-017 belum ditutup: Supabase end-to-end/RLS, assignment akun sebelum release, positive scope coverage lanjutan dan browser QA masih terbuka. AUD-004 transaksi keuangan tetap belum diselesaikan. Jangan ulang persistence/catalog; lanjutkan bukti adapter cloud dan pemenuhan assignment/QA sebelum release. Tidak ada commit/push/merge/deployment atau perubahan production.

## Kelanjutan transaksi Fees — 8 Desember 2026

Branch dan perubahan lokal sebelumnya dipertahankan. Migration baru 027 dan service/repository cloud mengikat payment, allocations, demand status, receipt serta refund/reversal dalam fungsi PostgreSQL tunggal yang juga dapat dipanggil Supabase RPC. PostgreSQL lokal: fault injection, retry, race, tenant negatif lulus (1 integration test). Regresi backend 271 lulus; build backend/frontend lulus. **Supabase RPC/RLS/grants NOT VERIFIED**, memory demo bukan transaksi atomik. Jangan menganggap AUD-004 selesai atau deploy; lihat checkpoint plan. Matriks permission owner dari batch enforcement tetap tersimpan.

## Handover Batch 1 terbaru — 8 Desember 2026

Lanjutkan dari bagian akhir `docs/product/SECURITY_BACKEND_IMPLEMENTATION_PLAN.md`; catatan historis di atas tidak menggantikan status terbaru. Branch `codex/security-backend-improvement`, seluruh diff/untracked dipertahankan, tanpa commit/push/deploy/production. Kasir idempotency, Fees 028, Demo memory rollback, role baca Demo dan stok langsung RPC 029 selesai pada source. Regresi 280/280, PG RBAC 3/3, Fees 1/1, stok 1/1, build penuh, diff check lulus. **Batch 1 belum selesai:** cloud PPDB, PO/SO/opening stock dan aset tetap multi-write; Supabase belum diverifikasi. Berikutnya tutup transaksi cloud tersebut tanpa mengubah 001–024 atau logika bisnis, lalu ulang tes terarah dan gate akhir. Batch 2/3 belum dimulai. Matriks keputusan owner tetap pada bagian enforcement implementation plan.

## Handover penutupan Batch 1 lokal — 8 Desember 2026

Checkpoint paling mutakhir ada di akhir `SECURITY_BACKEND_IMPLEMENTATION_PLAN.md`; paragraf sebelumnya adalah riwayat. Branch tetap `codex/security-backend-improvement`; semua perubahan lokal/untracked dipertahankan, tanpa commit/push/merge/deploy/production. Migration tambahan 030 opening stock, 031 PO/SO, 032 lifecycle aset, 033 PPDB conversion dan adapter Supabase RPC sudah diimplementasikan. Regresi backend 285/285, PostgreSQL lokal 9/9, build backend/frontend lulus. Tes route tambahan empat domain melengkapi tes Fees sebelumnya; semua jalur yang diuji tetap fail-closed. Batch 2A: uji RPC dan service role Supabase staging, grants/RLS efektif, browser QA menyeluruh, review keamanan akhir dan mapping permission akun production. Jangan menerapkan migration atau grant di production tanpa persetujuan. Supabase dan production **NOT VERIFIED**.
