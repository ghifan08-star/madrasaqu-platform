# Master Product Roadmap Madrasaqu

Status: keputusan arah produk pemilik, 8 Desember 2026. Implementasi lokal Program 02 telah disetujui; program lain tetap mengikuti gate dan persetujuan masing-masing. Madrasaqu melayani sekolah umum, madrasah, pesantren, dan yayasan multi-lembaga. Data saat ini fiktif untuk demo; pertahankan seed, Mode Demo, desain, dan hasil Antigravity. Pengguna selalu dapat bekerja manual tanpa AI.

## Status Program 04 — checkpoint lokal 04A–04C, 9 Desember 2026

Smart Import siswa, guru/pegawai, kelas, rombel, mapel; template XLSX; bulk siswa/guru; dan School Setup Wizard telah dibuat pada branch Program 04. Alur non-Demo dibuktikan pada backend dan PostgreSQL QA lokal; laporan serta batas QA browser ada di [`20-program-04-final-handover.md`](../ai-context/20-program-04-final-handover.md). Migrasi 036–039 belum diterapkan di production. Integration review Antigravity, staging, resource hosting, dan deployment gabungan masih menjadi gate; Program 04 belum live.

## Status Program 03 — checkpoint lokal final, 9 Desember 2026

Program 03A–03D selesai untuk satu integration review gabungan: navigasi sesi akademik dan hasil 03B dipertahankan; sesi aktif menjadi data tersimpan dan pembacaan/configuration tidak mengaktifkannya; dashboard siswa tidak menampilkan ringkasan administratif; dashboard operasional tidak menampilkan grafik/transaksi simulasi; Mode Demo tetap menggunakan ilustrasi. Handover dan risiko tersisa: [`17-program-03-final-handover.md`](../ai-context/17-program-03-final-handover.md). Status production readiness tidak dinaikkan dan belum ada push/merge/deploy.

## Visi dan prinsip

Madrasaqu berkembang menjadi Intelligent Education Operating System dengan satu fondasi API/service untuk web, mobile, AI, dan otomasi. Semua akses mengikuti sesi pengguna, tenant, cabang, role, permission, validasi server, serta audit. Model tidak diberi SQL bebas. Pekerjaan deterministik dilakukan backend tanpa token AI. Perubahan sensitif memerlukan preview, approval, revalidasi dan idempotency.

Empat phase manajemen: **Phase 1** audit/evaluasi; **Phase 2** penyempurnaan sistem dan fitur baru; **Phase 3** AI Assistant/Agent; **Phase 4** komersialisasi/production readiness. Dua belas prioritas berikut adalah urutan perencanaan dalam phase tersebut; dependency boleh ditarik lebih awal.

| Urutan | Program | Phase utama | Kondisi dan dependency | Hasil yang dituju |
|---|---|---|---|---|
| 01 | Audit & Product Evaluation | 1 | Berjalan; sumber `FEATURE_INVENTORY`, matriks, backlog, register V-01–V-19. | Master Audit Report berbasis bukti dan keputusan prioritas. |
| 02 | Security & Backend Improvement | 2 | **SELESAI & LIVE (`30cc604`, 9 Des 2026)**; migrasi `025`–`035`, hardening ACL `035`, & RBAC/transaksi aktif. Risiko residual pra-pelanggan nyata tercatat. | Akses dan transaksi teruji sebelum data pelanggan nyata. |
| 03 | Core Module Improvement | 2 | Bergantung pada 02 untuk data sensitif. | Workflow inti lengkap, laporan valid, demo tetap baik. |
| 04 | Smart Onboarding & Data Management | 2 | Bergantung pada kontrak data, validasi, tenant/branch, audit, transaksi. | Wizard, import CSV/XLSX, mapping, deduplikasi, preview, bulk, export, histori. |
| 05 | Smart Workspace & UI/UX | 2 | Audit fungsi eksisting dan riset pengguna; pertahankan sidebar push layout. | Global search, command palette, quick actions, dashboard role, responsive UX. |
| 06 | Madrasaqu AI Assistant & Agent | 3 | Gate 02–04 untuk tool data, permission dan idempotency. | Gemini Flash awal melalui gateway dan abstraksi provider sederhana; read-only → approval write → otomasi. Token/cost/kuota/log sejak API pertama. |
| 07 | Smart Workflow Automation | 3 | Gunakan service resmi dan scheduler/audit; aturan deterministik tanpa AI bila cukup. | Tagihan, pengingat, presensi, laporan, PPDB, approval dengan retry aman. |
| 08 | Executive Intelligence | 3 | Data lineage dan KPI tervalidasi; multi-lembaga/branch scope. | Dashboard kepala sekolah/yayasan dan laporan yang dapat ditelusuri. |
| 09 | Madrasaqu Mobile App | 3–4 | API/auth/role dan relasi wali-anak siap. Mulai responsive web/PWA; pilih native jika kebutuhan perangkat dan distribusi terbukti. | Satu ekosistem role-adaptive untuk wali, siswa, guru, pimpinan; backend yang sama. |
| 10 | SaaS Control Center | 2–4 | Tenant/feature flags ada; billing dan entitlement server perlu audit/desain. | Paket, trial, usage, add-on, cost AI, health, support. |
| 11 | External Integration | 2–4 | Keputusan vendor, consent, idempotency dan biaya. | Email/WhatsApp, payment, perangkat, GPS, storage sesuai kebutuhan pasar; pemerintah hanya jalur resmi. |
| 12 | Commercial Readiness | 4 | Semua P0 tertutup dan P1 pilot relevan selesai. | Pilot, support, keamanan, backup/restore, performance, privasi, monetisasi. |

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
