# Master Product Roadmap Madrasaqu

Status: urutan program diperbarui oleh owner, 9 Desember 2026. Program 01–06 selesai dan live pada `bcef432`. Madrasaqu melayani sekolah umum, madrasah, pesantren, dan yayasan multi-lembaga. Data saat ini fiktif untuk demo; pertahankan seed, Mode Demo, desain, dan hasil Antigravity. Pengguna selalu dapat bekerja manual tanpa AI.

## Status Program 06 — SELESAI & LIVE DI PRODUCTION (`bcef432`, 9 Desember 2026)

06A–06D dirilis ke `main` pada `bcef432` setelah integration review, backup terenkripsi + uji restore lokal, migrasi production `041–044` (`_schema_migrations` = `44`), verifikasi ACL/RLS, `npm run build`, `307/307` tes backend, `saas-postgres.integration.ts`, deployment Hostinger/Render, dan production smoke test non-Demo 5 akun Keychain (`MAK-ALH-001`). Tenant existing tanpa langganan tetap kompatibel. Keputusan komersial Basic/Pro, limit, kebijakan suspension, restore penuh `supabase_vault`, FK historis, dan pengujian PWA perangkat fisik tetap terbuka sebelum onboarding pelanggan komersial. Rincian: [`24-program-06-final-handover.md`](../ai-context/24-program-06-final-handover.md).

## Status Program 05 — SELESAI & LIVE (`c93f6cb`), 9 Desember 2026

Program 05A–05D (Smart Workspace, Adaptive Workspace, PWA, dan Selective Visual Cleanup) telah direview, diuji (`306/306` backend tests & `npm run build` lulus), di-merge ke `main` pada commit `c93f6cb`, dan dirilis ke production (Hostinger Actions `48277560651` & Render live). Tidak ada migrasi database baru (tetap `001`–`040`). Header PWA (`no-store` pada `index.html`, `sw.js`, `manifest.webmanifest`), smoke test API 5 peran non-Demo (`MAK-ALH-001`), dan verifikasi browser live lulus; lihat [`23-program-05-final-handover.md`](../ai-context/23-program-05-final-handover.md). Risiko residual Program 04 (restore penuh `supabase_vault`, FK historis, kapasitas Render Free, rotasi kredensial pra-komersial) dan uji perangkat fisik Android/iOS tetap dicatat sebelum pelanggan nyata.

## Status Program 04 — SELESAI & LIVE (`b5cb8ec`), 9 Desember 2026

Smart Import 5 modul, template XLSX, bulk siswa/guru CAS, School Setup Wizard, proteksi resource Render Free (`import-guard.ts`, batas 100 baris/batch), migrasi `036–040`, serta hotfix lookup PostgreSQL `userRepository.findById()` / `findByUsername()` telah dirilis ke production pada commit `b5cb8ec` (`305/305` backend tests & build lulus; Hostinger & Render live). Smoke test non-Demo production, isolasi tenant/permission, dan login seluruh 5 akun uji (`ghifan.superadmin`, `admin.alhikmah`, `kepala.alhikmah`, `guru.alhikmah`, `siswa.26271001`) lulus `HTTP 200`; lihat [`20-program-04-final-handover.md`](../ai-context/20-program-04-final-handover.md). Madrasaqu beroperasi dalam **Private Alpha — Closed Access** dengan fokus pada sistem operasional sekolah; Program 04 resmi ditutup dan siap melanjutkan ke Program 05.

## Status Program 03 — SELESAI & LIVE (`2718cc3`), 9 Desember 2026

Program 03A–03D telah direview, diuji (291/291 backend tests, build lulus), dan di-release ke production pada commit `2718cc3` (Hostinger & Render live). Navigasi sesi akademik dan hasil 03B dipertahankan; sesi aktif menjadi data tersimpan dan pembacaan/configuration tidak mengaktifkannya; dashboard siswa tidak menampilkan ringkasan administratif; dashboard operasional tidak menampilkan grafik/transaksi simulasi; Mode Demo tetap menggunakan ilustrasi. Handover dan risiko tersisa: [`17-program-03-final-handover.md`](../ai-context/17-program-03-final-handover.md). Status commercial-ready tetap menunggu penutupan risiko residual Program 02 (restore penuh `supabase_vault`, rotasi secret/reset password non-demo, dan keputusan permission sensitif). Program 04 siap dimulai.

## Visi dan prinsip

Madrasaqu berkembang menjadi Intelligent Education Operating System dengan satu fondasi API/service untuk web, mobile, AI, dan otomasi. Semua akses mengikuti sesi pengguna, tenant, cabang, role, permission, validasi server, serta audit. Model tidak diberi SQL bebas. Pekerjaan deterministik dilakukan backend tanpa token AI. Perubahan sensitif memerlukan preview, approval, revalidasi dan idempotency.

Empat phase manajemen tetap menjadi pengelompokan historis. Urutan keputusan owner untuk 12 program berikut mengatur pelaksanaan; dependency boleh ditarik lebih awal.

| Urutan | Program | Phase utama | Kondisi dan dependency | Hasil yang dituju |
|---|---|---|---|---|
| 01 | Audit & Product Evaluation | 1 | Berjalan; sumber `FEATURE_INVENTORY`, matriks, backlog, register V-01–V-19. | Master Audit Report berbasis bukti dan keputusan prioritas. |
| 02 | Security & Backend Improvement | 2 | **SELESAI & LIVE (`30cc604`, 9 Des 2026)**; migrasi `025`–`035`, hardening ACL `035`, & RBAC/transaksi aktif. Risiko residual pra-pelanggan nyata tercatat. | Akses dan transaksi teruji sebelum data pelanggan nyata. |
| 03 | Core Module Improvement | 2 | **SELESAI & LIVE (`2718cc3`, 9 Des 2026)**; sesi akademik read-only, PPDB password fix, dashboard role-aware & non-simulasi. | Workflow inti lengkap, laporan valid, demo tetap baik. |
| 04 | Smart Onboarding & Data Management | 2 | **SELESAI & LIVE (`b5cb8ec`, 9 Des 2026)**; migrasi 036–040. | Smart Import, bulk, School Setup Wizard dan proteksi resource. |
| 05 | Smart & Adaptive Workspace | 2 | **SELESAI & LIVE (`c93f6cb`, 9 Des 2026)**; tanpa migrasi baru. | 05A Smart Workspace, 05B Desktop/Mobile/Automatic Mode, 05C PWA, 05D Selective Visual Cleanup. |
| 06 | SaaS Control Center | 2–4 | **Implementasi lokal 06A–06D selesai; belum release.** Langganan manual dan entitlement/metrics tersedia; kebijakan trial, limit komersial, suspension dan provider health menunggu owner/gate. | Tata kelola tenant, paket, fitur dan pemantauan berbasis data aktual. |
| 07 | Commercial Readiness Essential | 4 | Setelah kontrol P0 dan P1 pilot relevan. | Keamanan, privasi, backup/restore, support, monitoring dan kesiapan pilot. |
| 08 | AI Assistant & Agent | 3 | Gate data, permission, privacy dan biaya provider. | Assistant read-only lalu tindakan dengan approval; abstraksi provider, kuota dan audit. |
| 09 | Executive Intelligence | 3 | Data lineage dan KPI tervalidasi; multi-lembaga/branch scope. | Dashboard pimpinan dan laporan yang dapat ditelusuri. |
| 10 | Workflow Automation | 3 | Gunakan service resmi dan scheduler/audit; aturan deterministik tanpa AI bila cukup. | Tagihan, pengingat, presensi, laporan dan approval dengan retry aman. |
| 11 | External Integrations | 2–4 | Keputusan vendor, consent, idempotency dan biaya. | Email/WhatsApp, payment, perangkat, GPS, storage sesuai kebutuhan pasar. |
| 12 | Advanced Features & Ecosystem Expansion | 3–4 | Setelah kebutuhan pelanggan dan fondasi program sebelumnya terbukti. | Pengembangan lanjutan ekosistem sesuai bukti penggunaan. |

## Gate dan milestone

1. **Gate A — laporan audit prioritas:** temuan source/test/unknown dipisah, backlog dan rencana implementasi siap ditinjau owner.
2. **Gate B — data pelanggan nyata:** P0 auth, RBAC, tenant/cabang, IDOR, transaksi keuangan, secret dan kontrol DB terbukti lewat test terisolasi dan review konfigurasi.
3. **Gate C — AI read-only:** service retrieval scoped, definisi KPI, privacy/provider review Gemini, token/kuota/cost/log, eval dan redaction siap.
4. **Gate D — AI write & automation:** preview, approval, revalidation, idempotency, audit dan kompensasi gagal teruji.
5. **Gate E — komersialisasi:** pilot terbatas, onboarding/support, billing/entitlement, backup restore, monitoring dan incident response terbukti.

Roadmap rinci dan status pekerjaan ada di `DEVELOPMENT_BACKLOG.md`; penilaian kesiapan saat ini ada di `MODULE_READINESS_MATRIX.md`. Perubahan penting pada kontrak API, schema inti 001–024, logika bisnis, biaya provider, atau production memerlukan keputusan pemilik sebelum implementasi.

Checkpoint dan gate release Program 02: [Security & Backend Implementation Plan](SECURITY_BACKEND_IMPLEMENTATION_PLAN.md#checkpoint-implementasi--8-desember-2026). Gate B–E belum terpenuhi.

Program 02: checkpoint RBAC PostgreSQL lokal tersedia; gate data pelanggan nyata tetap belum terpenuhi.


## Checkpoint enforcement — 8 Desember 2026

Status terbaru menggantikan catatan lama bahwa lima router belum memiliki catalog/guard: **FIXED pada source, PARTIALLY VERIFIED secara keseluruhan**. Catalog 025/026 dan guard untuk 82 route tersedia; tidak ada grant sensitif otomatis untuk role operasional. Regresi 271 tes/28 suites dan build frontend/backend lulus; 3 tes PostgreSQL RBAC/HTTP lulus. Bukti, matriks assignment owner, keterbatasan scope dan release/rollback ada pada [checkpoint aktif Program 02](SECURITY_BACKEND_IMPLEMENTATION_PLAN.md#checkpoint-aktif--enforcement-lima-domain-8-desember-2026).

AUD-002/AUD-017 belum ditutup: Supabase end-to-end/RLS, assignment akun sebelum release, positive scope coverage lanjutan dan browser QA masih terbuka. AUD-004 transaksi keuangan tetap belum diselesaikan. Jangan ulang persistence/catalog; lanjutkan bukti adapter cloud dan pemenuhan assignment/QA sebelum release. Tidak ada commit/push/merge/deployment atau perubahan production.

## Status Program 02 / Batch 1 terbaru — 8 Desember 2026

**PARTIALLY VERIFIED, belum selesai.** Integritas Fees dan stok langsung meningkat dengan migration 028/029 dan uji PostgreSQL lokal; retry kasir serta rollback Demo diperbaiki. PPDB, alur PO/SO/opening stock, dan lifecycle aset cloud masih P0 karena transaksi lintas tabel belum satu unit. Gate Batch 2 dan production tetap tertutup. Rujuk checkpoint terbaru pada `SECURITY_BACKEND_IMPLEMENTATION_PLAN.md`; tidak ada deploy atau perubahan production.

## Gate Batch 2A setelah implementasi lokal — 8 Desember 2026

**VERIFIED lokal / NOT VERIFIED Supabase.** Migration 030–033 menutup multi-write cloud PPDB, opening stock, PO/SO dan lifecycle aset pada source; 285 tes backend, 9 tes PostgreSQL, serta build penuh lulus. Batch 2A dapat memulai verifikasi staging Supabase, grants/RLS, browser QA dan final security review. Production release tetap **DEFERRED** sampai hasil Batch 2 disetujui dan assignment permission akun operasional diputuskan.
