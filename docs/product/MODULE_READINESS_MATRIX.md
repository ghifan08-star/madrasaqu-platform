# Matriks Kesiapan Modul — Audit Phase 1B

## Delta Program 03 final — 9 Desember 2026

Dashboard: Mode Demo tetap mempertahankan chart/transaksi fiktif; mode operasional membatasi konten ke data dari endpoint yang ada, memperbaiki mapping `month_collection`/`total_demand`/`total_overdue`, menghitung jumlah siswa/guru dari daftar users berizin, dan memberi status belum tersedia untuk presensi/PPDB. Siswa mendapat dashboard ringkas tanpa KPI atau shortcut administratif; backend sumber users/fees sudah tetap memakai guard Program 02. Status tetap **partially implemented / not production-ready** karena dashboard belum memiliki data-lineage/filter periode yang disepakati untuk semua KPI, dan QA role-cloud belum dilakukan.

Periode akademik: `getCurrentSession` kini read-only, tidak membuat/mengganti periode; pengaturan sekolah tidak mengaktifkan; aktivasi eksplisit tetap terjaga oleh `academic_sessions.manage`. Tidak ada migrasi/schema berubah. History sesi dan relasi akademik tidak diubah. Tes fixture lokal menutup sesi aktif yang dipertahankan dan sekolah tanpa sesi. Kesiapan produksi tetap tidak dinaikkan.

## Delta Program 03B — 9 Desember 2026

PPDB/master siswa: jalur memory konversi dengan login diperbaiki; tes login sebelum/sesudah rombel dan penolakan tanpa password lulus secara lokal. Akademik/setting: konflik aktivasi otomatis saat pembacaan sesi teridentifikasi dan belum diubah. Fees, penugasan guru, presensi dan nilai mempertahankan relasi enrollment/assignment existing; tidak ada kenaikan skor production readiness sampai QA integrasi role, data cloud, dan keputusan sesi selesai. Detail di `../ai-context/16-program-03b-handover.md`.

## Delta Program 03A — 9 Desember 2026

Akademik: layar Tahun Ajaran & Sesi Akademik kini terjangkau dari sidebar dan AppShell melalui `academic_sessions.view`. Jalur kelas–rombel dan kelompok mata pelajaran tetap menggunakan modul aktif yang sudah ada. Pengaturan sekolah tetap menggunakan `CategorizedSettingsModule`. Build frontend/backend dan tes backend memory lulus; browser QA lokal dicatat di handover Program 03A. Skor production readiness **tidak dinaikkan** karena data/permission production dan keputusan semester belum terverifikasi. Tiga layar paralel yang tidak dipetakan tidak dihitung sebagai fungsi baru.

Tanggal: 8 Desember 2026. Skala dimensi 0–4: 0 tidak ada; 1 sangat parsial/kerangka; 2 sebagian terimplementasi atau buktinya terbatas; 3 terimplementasi dan diverifikasi sesuai bukti yang disebut; 4 teruji dalam operasi nyata. `NV` = belum diverifikasi. Nilai source tidak sama dengan production readiness.

Singkatan: FE frontend, API backend/API, DB data/persistensi, INT integrasi, PERM permission, SEC security, TEST, OPS operasional, AI kesiapan integrasi AI. Status tetap tertulis agar satu skor tinggi tidak menutupi blocker.

## Matriks ringkas

| Modul | FE | API | DB | INT | PERM | SEC | TEST | OPS | AI | Status | Bukti / celah utama |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| Dashboard | 2 | 2 | 1 | 1 | NV | NV | 1 | 1 | 1 | Partially implemented; hardcoded fallback/API mapping mismatch | `DashboardModule.tsx` membaca properti camelCase, sementara `/fees/dashboard` mengirim snake_case (`month_collection`, `total_demand`, `total_overdue`); KPI tetap contoh. Attendance/PPDB tidak diminta dari API; monthly chart tidak diisi dari backend. Bukan defect demo otomatis; P1 sebelum tenant aktual. |
| Schools/tenant | 2 | 2 | 2 | 2 | 2 | NV | 2 | NV | 1 | Partially implemented | `schools.routes.ts`, `tenant.service.ts`, `school.repository.ts`; lifecycle SaaS/billing belum terbukti. |
| Cabang/lokasi | 3 | 3 | 3 | 2 | 2 | NV | 2 | NV | 2 | Functional but incomplete | `locations.routes.ts`, `location.repository.ts`; cakupan cabang query-per-query belum diaudit. |
| Users/roles/RBAC | 3 | 3 | 3 | 2 | 2 | 1 | 2 | NV | 1 | Functional; security gate | `auth.middleware.ts`, `authorize.middleware.ts`, `roles.routes.ts`; predicate Super Admin, scopes, secret/login perlu audit terpisah. |
| Siswa/staf/orang tua | 3 | 3 | 3 | 2 | 2 | NV | 2 | NV | 2 | Functional but incomplete | `people.routes.ts`, `people.service.ts`, `profile.repository.ts`; create/update multi-table dan impor belum lengkap/belum diverifikasi. |
| PPDB | 3 | 3 | 3 | 2 | 2 | 1 | 2 | NV | 2 | Functional but incomplete | `admissions.routes.ts`, `admissions.service.ts`, migration 024, tests `admission-onboarding-scope`, `admissions.repository.ts`; public rate limit in-memory. |
| Akademik | 3 | 3 | 3 | 2 | 2 | NV | 2 | NV | 2 | Functional but incomplete | `academic.routes.ts`, `academic.service.ts`, `academic.repository.ts`; 3 file layar tidak dipetakan ke shell. |
| Jadwal | 3 | 3 | 3 | 2 | 1 | 1 | 2 | NV | 2 | Functional but incomplete; mutation authorization needs verification | Router memasang auth + tenant; repository mengikat query pada `school_id`. `timetable.routes.ts` tidak memasang `requirePermission`; service internal memeriksa context untuk teacher schedule, sedangkan mutasi menerima `actorContext` luas. Test versioning ada; role mutasi dan scope cabang perlu diuji. |
| Presensi | 3 | 3 | 3 | 2 | 0 | 1 | 2 | NV | 2 | Functional but incomplete; authorization source gap | Router memasang auth + tenant dan repository yang ditelusuri menyaring `school_id`; namun tidak ada `requirePermission`, service menerima schoolId/actorId tanpa konteks permission, dan validasi scope cabang belum terbukti. Test domain bukan bukti semua operasi role-gated. |
| SPP/keuangan | 3 | 3 | 3 | 2 | 0 | 1 | 2 | NV | 1 | Functional but incomplete; security/integrity gate | Route memasang auth + tenant; repository yang ditelusuri menggunakan `school_id`, tetapi route tidak memasang `requirePermission`, service tidak menerima `UserContext`, dan scope cabang belum terbukti. `collectPayment`/`processRefund` menulis beberapa record berurutan; transaksi atomik tidak teridentifikasi. P0 sebelum tenant aktual; runtime/RLS **NOT VERIFIED**. |
| Ujian/nilai/rapor | 3 | 3 | 3 | 2 | 0 | 1 | 1 | NV | 2 | Partially implemented; authorization source gap | Router memasang auth + tenant, tetapi tidak `requirePermission`; service mengambil schoolId/actorUserId tanpa `UserContext`. Filter school-level tersedia di repository yang ditelusuri; hak guru/cakupan kelas dan RLS perlu diuji sebelum nilai aktual digunakan. |
| Komunikasi | 3 | 2 | 2 | 1 | 0 | 1 | 2 | 1 | 1 | Partially implemented; permission source gap | Router memasang auth + tenant dan repository yang ditelusuri menyaring `school_id`, namun tidak `requirePermission`; service menerima schoolId/userId tanpa UserContext. Provider memiliki mock SMS/email; delivery production dan branch scope perlu verifikasi. |
| Transportasi | 3 | 3 | 3 | 2 | 1 | 1 | 2 | NV | 1 | Functional but incomplete; branch scope needs verification; GPS not configured | Banyak route memakai `requirePermission`, tetapi `authorize.middleware.ts` tidak membaca query `location_id`; `GET /vehicles` dan `/trips` memakai filter snake_case, lalu service/repository hanya membatasi school id + filter yang diminta. P0 branch-scope trace/test sebelum tenant aktual. GPS route hanya GET `/tracking`; UI menunjukkan NOT_CONFIGURED. |
| Inventaris | 3 | 3 | 3 | 2 | 2 | NV | 2 | NV | 2 | Functional but incomplete | `inventory.routes.ts`, `inventory.service.ts`, migrations 018–020, `inventory.test.ts`; transaksi dan ledger consistency perlu audit. |
| Aset | 3 | 3 | 3 | 2 | 2 | NV | 2 | NV | 2 | Functional but incomplete | `asset.routes.ts`, `asset.service.ts`, migration 021, `asset_management.test.ts`; lifecycle operasional belum dibuktikan. |
| Perpustakaan | 3 | 3 | 3 | 2 | 2 | NV | 2 | NV | 2 | Functional but incomplete | `library.routes.ts`, `library.service.ts`, migration 022, `library_management.test.ts`. |
| Pengaturan/feature flags | 2 | 2 | 2 | 1 | 2 | NV | 1 | NV | 1 | Partially implemented | `config.routes.ts`, `config.service.ts`; katalog fitur ada, enforcement paket per endpoint belum diverifikasi. |
| Audit log | 2 | 2 | 2 | 1 | 2 | 1 | 1 | NV | 1 | Partially implemented | `audit.routes.ts`, `audit.service.ts`, `audit-logging.test.ts`; immutability, retention, completeness belum dibuktikan. |
| Mode Demo | 3 | 0 | 1 | 0 | 0 | 1 | 1 | 0 | 0 | Demo only | `demoSandbox.ts` seed/mock dan localStorage; `DEMO_USER_CONTEXT` memberi `is_super_admin: true`, berlaku sandbox lokal, bukan auth production. |
| GPS live tracking | 1 | 0 | 0 | 0 | NV | NV | 0 | 0 | 0 | Placeholder / needs verification | `GpsLiveTrackingModule.tsx` dan route transport; tidak ada provider GPS yang teridentifikasi dari inspeksi ini. |

## Arti status

- **Production-ready:** belum ada modul yang dapat diberi status ini dari audit source saja. Perlu uji end-to-end pada environment dan role nyata, serta bukti operasional.
- **Functional but incomplete:** frontend/API/service/repository sudah tampak, sebagian tes ada, tetapi alur, tenant/permission, persistensi production atau kesiapan operasional belum seluruhnya diverifikasi.
- **Partially implemented:** ada implementasi yang signifikan dengan celah besar atau bukti domain/test tidak cukup.
- **Demo only:** berjalan di sandbox lokal browser, bukan bukti integrasi backend.
- **Frontend only/placeholder:** ada layar namun alur API/data nyata tidak teridentifikasi atau UI mengisyaratkan kemampuan eksternal yang belum terbukti.
- **Not implemented:** tidak ditemukan di cakupan source yang diperiksa. Tidak berarti tidak ada di sistem eksternal.
- **Needs verification:** bukti belum cukup untuk klasifikasi yang lebih tegas.

## Dasar dan batas skor

Skor adalah triase audit dari source, tidak diklaim sebagai hasil pengujian. FE 3 berarti banyak komponen dan alur form/list ditemukan; bukan verifikasi browser. API/DB 3 berarti route/service/repository dan migrasi ada; bukan uji produksi. Skor SEC 1 pada beberapa domain sensitif hanya mengakui adanya auth + tenant middleware dan filter `school_id` yang terlihat pada repository terbatas; itu tidak membuktikan RLS, IDOR resistance, role permission atau cabang aman. Permission tidak diberi nilai tinggi tanpa uji per operasi. OPS hampir semuanya NV karena pilot, backup restore, support, SLA, onboarding, dan data migration tidak diverifikasi. AI 0–2 karena belum ada AI Gateway, orchestration, tool contract, AI audit/usage, atau safeguards khusus yang terlihat.

Build lokal: `npm run build` lulus pada 8 Desember 2026. Catatan build: warning PostCSS `from` dan chunk JS sekitar 2.60 MB / 493 KB gzip di atas ambang 500 KB minifikasi. `npm run test:backend` tidak dapat memulai test karena `tsx` gagal membuka IPC pipe (`EPERM`) di sandbox. Jalur ekuivalen Node `NODE_ENV=test node --import tsx --test tests/**/*.test.ts` berhasil pada backend: 236 test, 28 suite, 0 gagal. Test menggunakan jalur lokal/in-memory dan tidak membuktikan perilaku database production atau frontend/browser.

## Delta implementasi Program 02 — 8 Desember 2026

Skor kesiapan production belum dinaikkan. Auth **PARTIALLY VERIFIED** (konfigurasi/session/login lokal); transport **PARTIALLY VERIFIED** (list vehicles/trips dan ID guard tertentu); fees **PARTIALLY VERIFIED** (validasi sebelum write, belum atomicity). Attendance, exams, communication, timetable masih memiliki gap RBAC/class/ownership; inventory/assets/PPDB transaksi **DEFERRED**. Persistence authorization cloud dan RLS **NOT VERIFIED**. Frontend flag platform diselaraskan ke backend; Mode Demo/seed tidak diubah, browser QA baru belum dilakukan. Lihat [checkpoint implementasi](SECURITY_BACKEND_IMPLEMENTATION_PLAN.md#checkpoint-implementasi--8-desember-2026) untuk bukti dan gate release.

## Delta RBAC persistence — 8 Desember 2026

Fondasi RBAC pada PostgreSQL lokal PARTIALLY VERIFIED (create/read/revoke, membership, fail-closed). Kesiapan domain dan production tidak dinaikkan karena Supabase, RLS, lima router dan transaksi belum terbukti.


## Checkpoint enforcement — 8 Desember 2026

Status terbaru menggantikan catatan lama bahwa lima router belum memiliki catalog/guard: **FIXED pada source, PARTIALLY VERIFIED secara keseluruhan**. Catalog 025/026 dan guard untuk 82 route tersedia; tidak ada grant sensitif otomatis untuk role operasional. Regresi 271 tes/28 suites dan build frontend/backend lulus; 3 tes PostgreSQL RBAC/HTTP lulus. Bukti, matriks assignment owner, keterbatasan scope dan release/rollback ada pada [checkpoint aktif Program 02](SECURITY_BACKEND_IMPLEMENTATION_PLAN.md#checkpoint-aktif--enforcement-lima-domain-8-desember-2026).

AUD-002/AUD-017 belum ditutup: Supabase end-to-end/RLS, assignment akun sebelum release, positive scope coverage lanjutan dan browser QA masih terbuka. AUD-004 transaksi keuangan tetap belum diselesaikan. Jangan ulang persistence/catalog; lanjutkan bukti adapter cloud dan pemenuhan assignment/QA sebelum release. Tidak ada commit/push/merge/deployment atau perubahan production.

## Delta kesiapan Batch 1 — 8 Desember 2026

Fees **PARTIALLY VERIFIED**: payment/refund serta adjustment/cancel/generate demand atomik pada PostgreSQL lokal; kasir dan Demo retry/rollback teruji; Supabase belum. Inventory **PARTIALLY VERIFIED**: stock in/out/adjustment RPC atomik teruji PostgreSQL, PO/SO/opening stock cloud belum. PPDB dan Assets **PARTIALLY VERIFIED Demo, NOT VERIFIED cloud atomicity**. Lima domain guard tetap **PARTIALLY VERIFIED** karena assignment production/staging Supabase/QA belum. Tidak ada modul dinaikkan menjadi production-ready. Bukti dan gate ada pada checkpoint terbaru implementation plan.

## Delta verifikasi lokal akhir Batch 1 — 8 Desember 2026

PPDB, Inventory dan Assets kini **VERIFIED PostgreSQL lokal / NOT VERIFIED Supabase** untuk RPC atomik 030–033, rollback dan isolasi pada jalur uji. Fees tetap **VERIFIED PostgreSQL lokal / NOT VERIFIED Supabase** untuk 027–028. Lima domain permission **PARTIALLY VERIFIED**: guard dan tes HTTP positif/negatif bertambah, tetapi assignment production dan seluruh variasi route belum diuji. Skor kesiapan production belum dinaikkan; Batch 2A harus memverifikasi staging/RLS/grants/browser. Bukti 285 backend, 9 PostgreSQL, build penuh ada pada implementation plan.
