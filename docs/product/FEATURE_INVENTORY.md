# Inventaris Fitur Madrasaqu — Audit Phase 1B

## Delta Program 03A — 9 Desember 2026

`AcademicSessionsModule` kini terhubung ke sidebar dan AppShell melalui `academic_sessions.view`; QA browser Mode Demo menampilkan daftar dan sesi berjalan. Catatan inventaris historis di bawah tentang empat layar yang tidak dipetakan adalah snapshot audit 8 Desember: yang tersisa tidak dipetakan ialah `ClassesSectionsModule`, `SubjectsGroupsModule`, dan `SchoolSettingsModule`, sementara fungsi bisnisnya sudah tersedia melalui `ClassSectionSetupModule`, `SubjectGroupsModule`, dan `CategorizedSettingsModule`. Penyatuan implementasi paralel masih menunggu keputusan bisnis dan review integrasi.

Tanggal audit: 8 Desember 2026. Cakupan: source `packages/frontend` dan `packages/backend` serta migrasi/test yang ada. Ini inventaris source, bukan jaminan semua fitur siap menerima data tenant nyata.

**Konteks pemilik:** Madrasaqu masih pada tahap pengembangan, demonstrasi, dan persiapan presentasi; belum ada sekolah pelanggan yang menggunakan data operasional asli. Seluruh data operasional adalah fiktif/dummy. Pertahankan data demo, sekolah fiktif, seed, akun dan mock Mode Demo serta semua hasil Antigravity. Dummy yang disengaja bukan bug otomatis. Gunakan klasifikasi data di `../ai-context/12-product-stage-and-demo-data-policy.md`.

## Ringkasan cakupan

- 111 file modul React (`packages/frontend/src/modules/**`), dalam 23 domain folder.
- 20 router backend terdaftar pada `/api/v1`; 373 deklarasi verb route ditemukan secara statis (angka ini adalah deklarasi `.get/.post/.put/.patch/.delete`, bukan jumlah skenario API atau jaminan route unik).
- 20 file service level teratas (termasuk folder gateway dengan provider) dan 21 repository ditemukan.
- Migrasi inti 001–024; skema production aktif dan drift **NOT VERIFIED**.
- 22 file test backend. `npm run test:backend` gagal sebelum test mulai karena `tsx` tidak dapat membuat IPC pipe pada sandbox (`EPERM`). Jalur ekuivalen `NODE_ENV=test node --import tsx --test tests/**/*.test.ts` berhasil: 236 test, 28 suite, 0 gagal. Test berjalan pada lingkungan lokal/in-memory; bukan bukti PostgreSQL production atau alur browser.

## Progres audit bertahap

**Batch 1 selesai:** inventaris file semua domain/submodul; pengecekan komponen yang dipetakan ke `AppShell`; enumerasi route API aktual; pencatatan service/repository/migrasi/test yang berhubungan per domain; pemeriksaan statis Mode Demo, dashboard, komunikasi, GPS; build dan test backend in-memory.

**Batch 2 berjalan (security trace awal selesai; validasi operasional masih terbuka):** `DashboardModule` ditrace ke `/users`, `/fees/dashboard`, `/fees/payments`. Lima router sensitif memasang auth + tenant middleware dan `app.ts` tidak memberi authorization global; repository terpilih membatasi `school_id`. Tidak ditemukan `requirePermission` di router-router itu, empat service tidak menerima `UserContext`, dan scope cabang/permission alternatif per aksi belum terverifikasi. Audit tambahan menemukan `x-branch-id` menjadi active context tanpa membership check, dan `requirePermission` membaca query `locationId` tetapi tidak `location_id`; list transport memakai snake_case dan tidak memvalidasi permitted branch di service. Targeted test auth/tenant service lulus 21/21 in-memory. Uji middleware `ONE_LOCATION` juga membuktikan query `location_id` cabang lain diteruskan, sedangkan `locationId` ditolak 403; router lengkap belum diuji. Ini gate RBAC/scope P0 sebelum data tenant aktual, bukan bukti akses anonim atau cross-tenant sekolah. Temuan V-14, V-18, V-19 dan AUD-017/018 diperinci di `docs/ai-context/08-audit-register-and-checklists.md`.

**Batch 2b — integritas/schema statis:** source `fees.service.ts` menunjukkan posting pembayaran/refund multi-write berurutan dan tidak ada pemanggilan `withTransaction()` yang ditemukan. Scan SQL pada migrations 001–024 dan `consolidated_supabase_setup.sql` menemukan 39/122 tabel unik tanpa deklarasi ENABLE RLS eksplisit serta lima tabel detail inventory RLS-enabled tanpa policy eksplisit dalam file gabungan. Ini indikasi untuk rekonsiliasi schema, bukan bukti runtime breach; privilege DB, migration aktif, policy/grants efektif dan atomicity PostgreSQL belum diuji. Detail V-15/V-16 dan AUD-004/005.

**Batch berikutnya masih diperlukan sebelum menyebut audit produk menyeluruh selesai:** (a) trace aksi UI per domain dari handler → route → service → repo → tabel → permission; (b) rekonsiliasi tabel/FK/unique/check/RLS antara migrations dan consolidated setup, termasuk financial and inventory integrity; (c) verifikasi branch scope, Super Admin global vs school admin, feature flags/paket per endpoint; (d) tinjau report/export, mock/hardcode dan alur error per submodul; (e) targeted test pada environment lokal terisolasi untuk role, rollback dan adapter PostgreSQL jika tersedia. Production DB/config, privilege efektif, alur browser sekolah, dan role operasional **NOT VERIFIED**. Lihat backlog AUD-001/002/004/005/006/007/011/012/017.

## Inventaris domain dan submodul

Semua nama berikut adalah file layar yang ditemukan. `AppShell.tsx` memuat komponen sebagai modul tab kecuali 4 file yang ditandai **belum dipetakan ke shell**. Kehadiran komponen/import bukan bukti bahwa pengguna dapat menjangkaunya dari menu/role.

| Domain | Submodul frontend | Jalur backend utama | Sumber data utama (keluarga tabel/migrasi) | Status bukti awal |
|---|---|---|---|---|
| Dashboard | `dashboard/DashboardModule` | `/users`, `/fees/dashboard`, `/fees/payments` | `users` dan data fee terkait; attendance/PPDB tidak diminta layar ini | **Partially implemented; illustrative fallback/API mapping mismatch**. Fee API mengirim snake_case namun UI membaca camelCase; angka contoh tetap dipakai pada kondisi tertentu. Ini gap integrasi/kesiapan tenant aktual, bukan temuan terhadap fiktifnya fixture presentasi. |
| Tenant & cabang | `schools/SchoolsModule`, `locations/LocationsModule` | `/schools`, `/locations`; `tenant`, `school`, `location` | `schools`, `locations` (001, 006) | Backend terdaftar; lifecycle onboarding/billing **partially implemented / needs verification**. |
| Pengguna & people | `users/UsersModule`, `students/StudentsMasterModule`, `staff/StaffMasterModule`, `parents/ParentsMasterModule`, `designations/DesignationsModule`, `taxonomy/{TaxonomyMaster,CategoriesTypes,TagsLabels}Module` | `/users`, `/people` | `users`, `student_profiles`, `staff_profiles`, relasi orang tua, kategori/tag/label (005, 008, 009) | CRUD service luas; multi-record atomicity dan halaman tidak terpetakan perlu verifikasi. |
| PPDB | `admissions/AdmissionsModule` | `/admissions` | `admission_sources`, `admission_enquiries`, `admission_followups`, `admission_applications` (024) | **Functional but incomplete / needs verification**; ada endpoint publik. |
| Akademik | `academics/{AcademicSessions,ClassSectionSetup,ClassesMaster,ClassesSections,SectionsMaster,SubjectsMaster,SubjectGroups,SubjectsGroups,SubjectOfferings,StudentAssignment,TeacherAssignments,MyTeachingSchedule}Module` | `/academics` | sesi, kelas, seksi, enrolment, mata pelajaran, penugasan guru (006, 010, 012) | 2 layar tidak dirender shell: `AcademicSessionsModule`, `ClassesSectionsModule`, `SubjectsGroupsModule`; ada implementasi paralel/duplikat yang perlu dirapikan. |
| Jadwal | `timetable/{TimetableConfig,StudentTimetable}Module` | `/timetables` + `/academics` | `timetable_master`, `timetable_details`, penugasan (010) | Ada versi/aktivasi jadwal dan test versioned; router tidak memasang `requirePermission`; pemeriksaan guru ada untuk jadwal pribadi tetapi otorisasi konfigurasi/aktivasi perlu diverifikasi. |
| Presensi | `attendance/{StudentAttendance,StaffAttendance,AttendanceHistory,AttendanceDashboard,AttendanceReports}Module` | `/attendance` | `user_attendance`, `attendance_status_master`, `attendance_audit_log` (011) | Route/service dan test ada; source route tidak memasang `requirePermission`, service tidak menerima `UserContext`; role/cabang enforcement **high-risk NOT VERIFIED**. |
| SPP/keuangan | `fees/{FeeDashboard,FeeHeads,FeeStructures,StudentFeeAssignment,FeeCollection,FeeReceipts,FeeOutstanding,FeeDiscounts,FeeRefunds,FeeReports}Module` | `/fees` | `fee_heads`, `fee_structures`, `student_fee_demands`, adjustments, payments, allocations, receipts, refunds (013, 023) | CRUD/flow tersedia di source dan test management; route tidak memasang `requirePermission`, service tidak menerima `UserContext`; otorisasi peran/cabang dan transaksi/refund harus diperiksa sebelum tenant aktual. |
| Ujian & rapor | `exams/{ExamDashboard,ExamMaster,ExamStructure,ExamSchedule,MarksEntry,ExamResults,ReportCards,ExamReports}Module` | `/exams` | exam, structure, subject, schedule, nilai/hasil (014) | API/service ada; route tidak memasang `requirePermission`; role guru/cakupan kelas/publikasi nilai **high-risk NOT VERIFIED**. |
| Komunikasi | `communication/{CommunicationDashboard,AnnouncementsNotices,CommunicationHistory,CommunicationInbox,CommunicationTemplates,ComposeCommunication,DeliveryReports}Module` | `/communication` | `communications`, `communication_recipients`, templates/delivery (015) | Router tidak memasang `requirePermission`; service tidak menerima `UserContext`; provider mock ditemukan. Role pengirim/pembaca dan delivery production perlu diverifikasi. |
| Transportasi | `transport/{TransportDashboard,VehicleMaster,DriverStaff,RouteMaster,RouteStops,StudentTransportAssignment,DailyTrips,GpsLiveTracking,TransportReports}Module` | `/transport` | kendaraan, rute, halte, assignment, trip (016–017) | CRUD inti dan test ada; UI tracking menyatakan NOT_CONFIGURED. Route source hanya memperlihatkan `GET /tracking`; ingest MQTT/webhook tidak terbukti meski teks UI mengklaim REST API siap. |
| Inventaris | `inventory/{InventoryDashboard,Categories,Subcategories,Uom,Brands,Vendors,SkuMaster,OpeningStock,StockIn,StockOut,StockAdjustment,StockLedger,PurchaseOrders,SalesOrders,InventoryReports}Module` | `/inventory` | kategori/SKU/vendor/stok/order (018–020) | Banyak endpoint serta test; valuasi stok, transaksi atomik, urutan dokumen, dan laporan **needs verification**. |
| Aset | `assets/{AssetDashboard,AssetMaster,AssetCategories,AssetLocations,AssetAssignment,AssetMovement,AssetMaintenance,AssetDisposal,AssetReports}Module` | `/assets` | asset, kategori/lokasi, assignment/movement/maintenance/disposal (021) | Route/service dan test ada; lifecycle approval/write-off dan laporan **needs verification**. |
| Perpustakaan | `library/{LibraryDashboard,BookMaster,BookCopies,BookCategories,Authors,Publishers,LibraryMembers,LibraryIssueReturn,LibraryReservations,LibraryFines,LibraryLostDamaged,LibraryReports}Module` | `/library` | buku, copy, anggota, issue, reservation, fine, lost/damaged (022) | API/service dan test ada; kebijakan pinjam/denda serta integrasi siswa **needs verification**. |
| Akses & keamanan | `roles/{RolesMaster,RightsMaster,RoleRights,UserRoles,AccessScope,RolesPermissions}Module`, `audit/AuditLogsModule` | `/roles`, `/permissions`, `/audit` | roles, permissions, assignments, scopes, audit logs (001–007) | Berfungsi sebagai konfigurasi source; **security-critical**, perlu uji setiap endpoint dan role tenant. |
| Konfigurasi & paket | `settings/CategorizedSettingsModule`, `features/FeatureConfigModule`; `settings/SchoolSettingsModule` **tidak dipetakan ke shell** | `/config` | platform/school settings, `platform_features`, `school_features` (001, 003) | Feature catalog/enable toggle ada; billing, paket Basic/Pro, entitlement enforcement per API **NOT VERIFIED**. |

## Komponen source yang belum dipetakan ke AppShell

- `academics/AcademicSessionsModule.tsx`
- `academics/ClassesSectionsModule.tsx`
- `academics/SubjectsGroupsModule.tsx`
- `settings/SchoolSettingsModule.tsx`

Pemeriksaan ini membandingkan nama import AppShell dengan file pada domain folder. Dampak produk perlu ditelusuri ke menu/konfigurasi dinamis: komponen orphan bisa memang sengaja diganti layar lain, bukan otomatis fitur tersembunyi atau dead code.

## Mode Demo dan Production

`packages/frontend/src/demo/demoSandbox.ts` memuat seed tenant, cabang, orang, dan data operasional sintetis lalu menyimpan perubahan demo di `localStorage`. `packages/frontend/src/api/client.ts` mengalihkan request ketika mode demo aktif; backend tidak menjadi sumber persistensi demo. Ini **Demo only** untuk interaksi pada jalur yang didukung sandbox. Cakupan tiap endpoint demo dibanding production tidak diverifikasi menyeluruh dalam batch ini. Jangan memakai statistik/hasil demo sebagai bukti data live.

## Klasifikasi seed, mock, hardcoded, dan integrasi eksternal

- **Database seed:** `packages/backend/src/db/seed.ts` menyiapkan data baseline pada jalur memory engine; `packages/backend/src/db/migrations/004_demo_seed.sql` berisi seed tenant/demo SQL; `consolidated_supabase_setup.sql` juga memuat seed baseline/domain. Ketiganya adalah bentuk seed yang berbeda, bukan satu mekanisme tunggal. Menurut pemilik, konten fiktif memang disengaja. **Pertahankan**. Dari inspeksi source belum diverifikasi kapan masing-masing seed dijalankan pada environment, apakah hanya sekali/idempotent, dan bagaimana mencegah seed demo masuk ke tenant pelanggan kelak; catat untuk audit deployment/database mendatang.
- **Mode Demo:** `demoSandbox.ts` punya tenant/konteks/data sintetis dan browser storage; API client mengalihkan request ke sandbox. **Demo only by design**, bukan data pelanggan dan bukan bukti persistensi backend.
- **Dashboard utama:** `DashboardModule.tsx` menginisialisasi KPI, revenue 12 bulan, dan transaksi dengan nilai contoh. Fetch meminta `/users`, `/fees/dashboard`, `/fees/payments`; attendance rate dan PPDB applicants tidak bersumber dari endpoint di modul. Ada mismatch spesifik: `/fees/dashboard` mengembalikan `month_collection`, `total_demand`, `total_overdue` (snake_case, sesuai `FeeDashboardMetrics`), sedangkan dashboard utama membaca `monthCollection`, `totalDemand`, `totalOverdue` (camelCase); sehingga response backend yang terlihat tidak mengganti angka-angka itu. Jumlah siswa kecil/gagal dan payment kosong juga mempertahankan nilai contoh. Ini **bukan P0 dan bukan alasan menghapus fixtures presentasi**; tandai sebagai gap integrasi/kesiapan P1 sebelum tenant aktual, sambil mempertahankan pengalaman demo yang disepakati.
- **Komunikasi:** `communication.provider.ts` memiliki provider mock yang menghasilkan ID `mock-sms-*` dan `mock-email-*`; perlu dibuktikan provider nyata aktif ketika fungsi tersebut akan dipakai tenant. Mock untuk presentasi boleh dipertahankan.
- **GPS:** `GpsLiveTrackingModule.tsx` secara eksplisit menunjukkan `NOT_CONFIGURED`, `0.0 km/h`, `None`, dan “Live Tracking Unavailable”. Panel arsitektur menyebut ingest MQTT/webhook, tetapi route aktual yang ditemukan hanya `GET /tracking`; ingest nyata **not verified**. Status tampilan jujur ini dapat dipertahankan untuk demo.
- **Storage:** `storage.service.ts` memiliki fallback `Buffer.from('placeholder')`; jalur pemicu dan environment perlu ditelusuri sebelum menilai kesiapan unggah production.
- Pemeriksaan statis ini belum menginventarisasi setiap tombol/chart di 111 file. Ketiadaan temuan di layar lain bukan bukti bebas mock/hardcode; lanjutkan AUD-001/AUD-011. Jangan menghapus fixtures demi menurunkan temuan.

## Integrasi dan batas inventaris

Relasi lintas modul yang paling penting untuk audit alur: PPDB → siswa/enrolment; people → user/role/orang tua; kelas/enrolment → presensi, jadwal, nilai; siswa → permintaan SPP dan transportasi/perpustakaan; pembayaran → receipt/refund; inventory → order/stok ledger; asset → assignment/movement/maintenance/disposal; komunikasi → penerima dan delivery. Implementasi service menunjukkan sejumlah hubungan ini, tetapi kelengkapan business workflow dan database production belum diuji.

Untuk daftar endpoint persis, gunakan route handler di `packages/backend/src/routes/*.routes.ts`, bukan inferensi dari nama layar. Tabel detail hanya dapat dianggap pasti setelah migration, repository, pemetaan nama tabel, dan alur tiap endpoint ditinjau bersamaan. Audit ini tidak mengubah schema atau kontrak API.

### Test yang ada per domain

File test yang ditemukan (keberadaan test tidak sama dengan coverage memadai):

| Domain | File test |
|---|---|
| Auth/tenant/RBAC/users | `auth-school-id.test.ts`, `tenant-isolation.test.ts`, `rbac-authorization.test.ts`, `user-management.test.ts`, `people-access-security.test.ts` |
| People/academic | `people-management.test.ts`, `academic-foundation-complete.test.ts`, `academic-assignment.test.ts`, `student-class-assignment.test.ts`, `teacher-timetable.test.ts` |
| Jadwal/presensi | `timetable-versioned.test.ts`, `universal-attendance.test.ts` |
| PPDB | `admission-onboarding-scope.test.ts` |
| Keuangan | `fees-management.test.ts` |
| Komunikasi/audit | `communication.test.ts`, `audit-logging.test.ts` |
| Inventory/aset/transport/perpustakaan | `inventory.test.ts`, `asset_management.test.ts`, `transport.test.ts`, `library_management.test.ts` |
| Regresi/arsitektur/UI source | `architecture-correction.test.ts`, `ui-ux-module-correction.test.ts` |

Tidak ada file test eksplisit bernama dashboard, exams, storage, config/features, locations, atau GPS pada daftar yang ditemukan. Itu bukan bukti tidak ada coverage melalui suite lain; coverage runtime dan statement/branch **NOT VERIFIED**.

### Endpoint CRUD/workflow yang perlu dipastikan

Surface route yang ditemukan tidak menyediakan method delete untuk `/people/students/:id`, `/people/staff/:id`, atau `/people/parents/:id`; attendance memberi `POST /students` dan `POST /staff` serta GET, tanpa PUT/DELETE pada route attendance. Modul itu bisa memakai soft-delete/status atau alur koreksi di tempat lain, sehingga status kebutuhan bisnisnya **needs verification**, bukan langsung disebut bug. Sebaliknya, data payment/refund, hasil ujian, stock movement, issue/return perpustakaan memang workflow domain yang tidak tepat dipaksa sebagai CRUD generik; perlu status transition, pembatalan/compensation, otorisasi dan audit yang eksplisit.

### Peran dan feature flag

Peran sasaran per submodul di tabel turunan merupakan hipotesis produk. Bukti otoritatif harus diambil dari `requirePermission(...)` di route/service, `usePermission` pada komponen, role assignment dan data scope, lalu diuji. Menu/sidebar atau label “admin” bukan kontrol akses. `config.routes.ts` mengelola `platform_features`, `school_features`, dan settings, tetapi pada batch ini belum ditrace ke guard server pada setiap endpoint dan belum dibuktikan terkait langganan/tagihan.

## Penilaian turunan per file submodul (provisional)

Urutan angka: FE/API/DB/INT/PERM/SEC/TEST/OPS/AI. Nilai diwariskan dari domain pada matriks utama, bukan pengujian independen atas tiap file. Gunakan ini untuk memastikan tidak ada layar terlewat; skor rinci per alur tetap backlog audit. Role spesifik tiap halaman **NOT VERIFIED** karena menu dan permission dinamis harus ditelusuri bersama.

| Submodul | Shell | Skor FE/API/DB/INT/PERM/SEC/TEST/OPS/AI | Status bukti | Role target (belum diverifikasi per endpoint) |
|---|---|---|---|---|
| `academics/AcademicSessionsModule` | Tidak terpetakan | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/ClassSectionSetupModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/ClassesMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/ClassesSectionsModule` | Tidak terpetakan | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/MyTeachingScheduleModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/SectionsMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/StudentAssignmentModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/SubjectGroupsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/SubjectOfferingsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/SubjectsGroupsModule` | Tidak terpetakan | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/SubjectsMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `academics/TeacherAssignmentsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Partially implemented | Admin akademik/guru sesuai permission |
| `admissions/AdmissionsModule` | Ya | 3/3/3/2/2/1/2/NV/2 | Functional but incomplete | Petugas PPDB/admin |
| `assets/AssetAssignmentModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetCategoriesModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetDashboardModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetDisposalModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetLocationsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetMaintenanceModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetMovementModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `assets/AssetReportsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas aset/admin |
| `attendance/AttendanceDashboardModule` | Ya | 3/3/3/2/0/NV/2/NV/2 | Functional but incomplete; permission source gap | Guru/petugas presensi/admin |
| `attendance/AttendanceHistoryModule` | Ya | 3/3/3/2/0/NV/2/NV/2 | Functional but incomplete; permission source gap | Guru/petugas presensi/admin |
| `attendance/AttendanceReportsModule` | Ya | 3/3/3/2/0/NV/2/NV/2 | Functional but incomplete; permission source gap | Guru/petugas presensi/admin |
| `attendance/StaffAttendanceModule` | Ya | 3/3/3/2/0/NV/2/NV/2 | Functional but incomplete; permission source gap | Guru/petugas presensi/admin |
| `attendance/StudentAttendanceModule` | Ya | 3/3/3/2/0/NV/2/NV/2 | Functional but incomplete; permission source gap | Guru/petugas presensi/admin |
| `audit/AuditLogsModule` | Ya | 2/2/2/1/2/1/1/NV/1 | Partially implemented | Auditor/admin berizin |
| `communication/AnnouncementsNoticesModule` | Ya | 3/2/2/1/0/NV/2/1/1 | Partially implemented; permission source gap | Admin/petugas komunikasi; penerima |
| `communication/CommunicationDashboardModule` | Ya | 3/2/2/1/0/NV/2/1/1 | Partially implemented; permission source gap | Admin/petugas komunikasi; penerima |
| `communication/CommunicationHistoryModule` | Ya | 3/2/2/1/0/NV/2/1/1 | Partially implemented; permission source gap | Admin/petugas komunikasi; penerima |
| `communication/CommunicationInboxModule` | Ya | 3/2/2/1/0/NV/2/1/1 | Partially implemented; permission source gap | Admin/petugas komunikasi; penerima |
| `communication/CommunicationTemplatesModule` | Ya | 3/2/2/1/0/NV/2/1/1 | Partially implemented; permission source gap | Admin/petugas komunikasi; penerima |
| `communication/ComposeCommunicationModule` | Ya | 3/2/2/1/0/NV/2/1/1 | Partially implemented; permission source gap | Admin/petugas komunikasi; penerima |
| `communication/DeliveryReportsModule` | Ya | 3/2/2/1/0/NV/2/1/1 | Partially implemented; permission source gap | Admin/petugas komunikasi; penerima |
| `dashboard/DashboardModule` | Ya | 2/2/2/1/NV/NV/1/NV/1 | Needs verification | Pimpinan/admin sesuai permission |
| `designations/DesignationsModule` | Ya | 3/3/3/2/2/NV/1/NV/2 | Functional but incomplete | Admin SDM |
| `exams/ExamDashboardModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `exams/ExamMasterModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `exams/ExamReportsModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `exams/ExamResultsModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `exams/ExamScheduleModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `exams/ExamStructureModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `exams/MarksEntryModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `exams/ReportCardsModule` | Ya | 3/3/3/2/0/NV/1/NV/2 | Partially implemented; permission source gap | Guru/petugas akademik/admin |
| `features/FeatureConfigModule` | Ya | 2/2/2/1/2/NV/1/NV/1 | Partially implemented | Admin platform/tenant berizin |
| `fees/FeeCollectionModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeDashboardModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeDiscountsModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeHeadsModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeOutstandingModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeReceiptsModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeRefundsModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeReportsModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/FeeStructuresModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `fees/StudentFeeAssignmentModule` | Ya | 3/3/3/2/0/1/2/NV/1 | Functional but incomplete; permission source gap; high risk | Bendahara/admin keuangan |
| `inventory/BrandsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/CategoriesModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/InventoryDashboardModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/InventoryReportsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/OpeningStockModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/PurchaseOrdersModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/SalesOrdersModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/SkuMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/StockAdjustmentModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/StockInModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/StockLedgerModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/StockOutModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/SubcategoriesModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/UomModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `inventory/VendorsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Petugas gudang/admin |
| `library/AuthorsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/BookCategoriesModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/BookCopiesModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/BookMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/LibraryDashboardModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/LibraryFinesModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/LibraryIssueReturnModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/LibraryLostDamagedModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/LibraryMembersModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/LibraryReportsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/LibraryReservationsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `library/PublishersModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Pustakawan/admin |
| `locations/LocationsModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Admin lembaga/cabang |
| `parents/ParentsMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Wali murid/petugas berizin |
| `roles/AccessScopeModule` | Ya | 3/3/3/2/2/1/2/NV/1 | Functional; security gate | Admin akses/platform berizin |
| `roles/RightsMasterModule` | Ya | 3/3/3/2/2/1/2/NV/1 | Functional; security gate | Admin akses/platform berizin |
| `roles/RoleRightsModule` | Ya | 3/3/3/2/2/1/2/NV/1 | Functional; security gate | Admin akses/platform berizin |
| `roles/RolesMasterModule` | Ya | 3/3/3/2/2/1/2/NV/1 | Functional; security gate | Admin akses/platform berizin |
| `roles/RolesPermissionsModule` | Ya | 3/3/3/2/2/1/2/NV/1 | Functional; security gate | Admin akses/platform berizin |
| `roles/UserRolesModule` | Ya | 3/3/3/2/2/1/2/NV/1 | Functional; security gate | Admin akses/platform berizin |
| `schools/SchoolsModule` | Ya | 2/2/2/2/2/NV/2/NV/1 | Partially implemented | Platform Super Admin |
| `settings/CategorizedSettingsModule` | Ya | 2/2/2/1/2/NV/1/NV/1 | Partially implemented | Admin sekolah/platform berizin |
| `settings/SchoolSettingsModule` | Tidak terpetakan | 2/2/2/1/2/NV/1/NV/1 | Partially implemented | Admin sekolah/platform berizin |
| `staff/StaffMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Admin SDM |
| `students/StudentsMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/2 | Functional but incomplete | Admin kesiswaan |
| `taxonomy/CategoriesTypesModule` | Ya | 3/3/3/2/2/NV/1/NV/2 | Functional but incomplete | Admin data induk |
| `taxonomy/TagsLabelsModule` | Ya | 3/3/3/2/2/NV/1/NV/2 | Functional but incomplete | Admin data induk |
| `taxonomy/TaxonomyMasterModule` | Ya | 3/3/3/2/2/NV/1/NV/2 | Functional but incomplete | Admin data induk |
| `timetable/StudentTimetableModule` | Ya | 3/3/3/2/1/NV/2/NV/2 | Functional but incomplete; mutation authorization needs verification | Guru/admin akademik |
| `timetable/TimetableConfigModule` | Ya | 3/3/3/2/1/NV/2/NV/2 | Functional but incomplete; mutation authorization needs verification | Guru/admin akademik |
| `transport/DailyTripsModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/DriverStaffModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/GpsLiveTrackingModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/RouteMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/RouteStopsModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/StudentTransportAssignmentModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/TransportDashboardModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/TransportReportsModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `transport/VehicleMasterModule` | Ya | 3/3/3/2/2/NV/2/NV/1 | Functional but incomplete | Petugas transport/admin |
| `users/UsersModule` | Ya | 3/3/3/2/2/1/2/NV/1 | Functional; security gate | Admin akun |

## Katalog route backend aktual

Prefix router adalah `/api/v1/<route-domain>`. Daftar di bawah diekstrak dari deklarasi route source; middleware permission berlaku sesuai pemasangan route dan perlu ditinjau satu per satu. Ini membuktikan surface API terdaftar, bukan seluruh CRUD telah lengkap.

### `academic`

`GET /sessions` | `GET /sessions/current` | `POST /sessions` | `PUT /sessions/:id` | `POST /sessions/:id/set-current` | `DELETE /sessions/:id` | `GET /classes` | `POST /classes` | `PUT /classes/:id` | `POST /classes/reorder` | `DELETE /classes/:id` | `GET /sections` | `POST /sections` | `PUT /sections/:id` | `DELETE /sections/:id` | `GET /class-sections` | `POST /class-sections` | `DELETE /class-sections/:id` | `GET /subjects` | `POST /subjects` | `PUT /subjects/:id` | `DELETE /subjects/:id` | `GET /subject-groups` | `POST /subject-groups` | `PUT /subject-groups/:id` | `DELETE /subject-groups/:id` | `GET /class-subjects` | `POST /class-subjects` | `DELETE /class-subjects/:id` | `GET /student-enrollments` | `GET /student-enrollments/available` | `POST /student-enrollments/:id/end` | `POST /student-enrollments` | `POST /student-enrollments/bulk` | `POST /student-enrollments/:id/transfer` | `GET /student-enrollments/student/:studentId/history` | `GET /teacher-assignments` | `POST /teacher-assignments` | `DELETE /teacher-assignments/:id` | `GET /my-teaching-responsibilities` | `GET /my-teaching-schedule`

### `admissions`

`POST /public/enquiry` | `GET /dashboard-metrics` | `GET /sources` | `POST /sources` | `GET /enquiries` | `GET /enquiries/:id` | `POST /enquiries` | `PUT /enquiries/:id` | `GET /enquiries/:id/followups` | `POST /enquiries/:id/followups` | `GET /applications` | `GET /applications/:id` | `POST /applications` | `PUT /applications/:id` | `POST /applications/:id/convert`

### `asset`

`GET /dashboard` | `GET /categories` | `POST /categories` | `PUT /categories/:id` | `DELETE /categories/:id` | `GET /subcategories` | `POST /subcategories` | `PUT /subcategories/:id` | `DELETE /subcategories/:id` | `GET /assets` | `POST /assets` | `GET /assets/:id` | `PUT /assets/:id` | `DELETE /assets/:id` | `GET /assignments` | `POST /assignments` | `POST /assignments/:id/return` | `GET /movements` | `POST /movements` | `GET /maintenance` | `POST /maintenance` | `PUT /maintenance/:id/complete` | `GET /disposals` | `POST /disposals`

### `attendance`

`GET /students` | `POST /students` | `GET /staff` | `POST /staff` | `GET /history` | `GET /dashboard` | `GET /statuses`

### `audit`

`GET /`

### `auth`

`POST /login` | `GET /me` | `POST /switch-branch`

### `communication`

`GET /dashboard/stats` | `POST /preview-audience` | `GET /` | `GET /:id` | `POST /draft` | `PUT /:id/draft` | `DELETE /:id/draft` | `POST /publish` | `POST /schedule` | `POST /:id/cancel` | `POST /:id/duplicate` | `GET /:id/delivery-report` | `GET /inbox/me` | `POST /inbox/:recipientId/read` | `POST /inbox/:recipientId/acknowledge` | `GET /templates/list` | `POST /templates` | `PUT /templates/:id` | `DELETE /templates/:id` | `GET /gateways/status` | `POST /gateways/config` | `POST /gateways/test`

### `config`

`GET /user-types` | `POST /user-types` | `GET /features` | `PUT /features/:key` | `GET /settings` | `PUT /settings/:key` | `GET /platform-catalog` | `GET /settings/academic-session` | `PUT /settings/academic-session` | `GET /settings/localization` | `PUT /settings/localization`

### `exams`

`GET /` | `POST /` | `GET /structures/list` | `POST /structures` | `PUT /structures/:id` | `DELETE /structures/:id` | `GET /schedules/list` | `POST /schedules` | `PUT /schedules/:id` | `DELETE /schedules/:id` | `GET /grades` | `GET /marks-roster` | `POST /marks/bulk` | `GET /results` | `POST /results/publish` | `GET /report-card/:studentUserId` | `GET /analytics/dashboard` | `GET /reports/subject-performance` | `GET /reports/marks-entry-status` | `GET /:id([0-9a-fA-F-]{36})` | `PUT /:id([0-9a-fA-F-]{36})` | `POST /:id([0-9a-fA-F-]{36})/status` | `DELETE /:id([0-9a-fA-F-]{36})`

### `fees`

`GET /heads` | `GET /heads/:id` | `POST /heads` | `PUT /heads/:id` | `DELETE /heads/:id` | `GET /structures` | `GET /structures/:id` | `POST /structures` | `PUT /structures/:id` | `DELETE /structures/:id` | `GET /demands` | `POST /demands/generate` | `GET /demands/:id` | `POST /demands/:id/cancel` | `POST /demands/:id/adjustments` | `GET /payments` | `POST /payments` | `GET /payments/:id` | `GET /receipts` | `GET /receipts/:id` | `GET /refunds` | `POST /refunds` | `GET /ledger/:studentUserId` | `GET /dashboard` | `GET /reports/:reportType`

### `inventory`

`GET /dashboard` | `GET /reports/valuation` | `GET /reports/low-stock` | `GET /categories` | `POST /categories` | `PUT /categories/:id` | `DELETE /categories/:id` | `GET /subcategories` | `POST /subcategories` | `PUT /subcategories/:id` | `DELETE /subcategories/:id` | `GET /uoms` | `POST /uoms` | `PUT /uoms/:id` | `DELETE /uoms/:id` | `GET /brands` | `POST /brands` | `PUT /brands/:id` | `DELETE /brands/:id` | `GET /vendors` | `POST /vendors` | `PUT /vendors/:id` | `DELETE /vendors/:id` | `GET /products` | `GET /products/:id` | `POST /products` | `PUT /products/:id` | `DELETE /products/:id` | `GET /skus` | `GET /skus/:id` | `POST /skus` | `PUT /skus/:id` | `DELETE /skus/:id` | `GET /stock` | `POST /opening-stock` | `GET /ledger` | `GET /purchase-orders` | `GET /purchase-orders/:id` | `POST /purchase-orders` | `POST /purchase-orders/:id/receive` | `POST /purchase-orders/:id/cancel` | `GET /sales-orders` | `GET /sales-orders/:id` | `POST /sales-orders` | `POST /sales-orders/:id/fulfill` | `POST /sales-orders/:id/cancel` | `GET /stock-in` | `POST /stock-in` | `GET /stock-out` | `POST /stock-out` | `GET /adjustments` | `POST /adjustments`

### `library`

`GET /dashboard` | `GET /settings` | `PUT /settings` | `GET /categories` | `POST /categories` | `PUT /categories/:id` | `DELETE /categories/:id` | `GET /authors` | `POST /authors` | `PUT /authors/:id` | `GET /publishers` | `POST /publishers` | `PUT /publishers/:id` | `GET /books` | `GET /books/:id` | `POST /books` | `PUT /books/:id` | `GET /copies` | `GET /copies/barcode/:code` | `GET /copies/:id` | `POST /copies` | `PUT /copies/:id` | `GET /members` | `GET /members/user/:userId` | `GET /members/:id` | `POST /members` | `PUT /members/:id` | `GET /issues` | `POST /issues` | `POST /issues/:id/return` | `POST /issues/:id/renew` | `GET /reservations` | `POST /reservations` | `POST /reservations/:id/cancel` | `GET /fines` | `POST /fines/:id/pay` | `POST /fines/:id/waive` | `GET /lost-damaged` | `POST /lost-damaged/lost` | `POST /lost-damaged/damaged` | `POST /lost-damaged/dispose`

### `locations`

`GET /` | `GET /:id` | `POST /` | `PUT /:id`

### `people`

`POST /upload` | `POST /storage/signed-url` | `GET /designations` | `POST /designations` | `PUT /designations/:id` | `DELETE /designations/:id` | `GET /categories` | `POST /categories` | `PUT /categories/:id` | `DELETE /categories/:id` | `GET /subcategories` | `POST /subcategories` | `PUT /subcategories/:id` | `DELETE /subcategories/:id` | `GET /tags` | `POST /tags` | `PUT /tags/:id` | `DELETE /tags/:id` | `GET /labels` | `POST /labels` | `PUT /labels/:id` | `DELETE /labels/:id` | `GET /students` | `POST /students` | `PUT /students/:id` | `GET /staff` | `POST /staff` | `PUT /staff/:id` | `GET /parents` | `POST /parents` | `PUT /parents/:id` | `POST /parents/:id/students` | `DELETE /parents/:id/students/:studentId` | `GET /students/:id/parents` | `GET /users/:id/profile` | `PUT /users/:id/taxonomy`

### `permissions`

`GET /` | `GET /scopes`

### `roles`

`GET /` | `GET /:id` | `POST /` | `PUT /:id` | `DELETE /:id` | `PUT /:id/permissions` | `POST /:id/permissions` | `DELETE /:id/permissions/:permissionId` | `GET /user-assignments/all` | `PUT /user-assignments/:userId` | `GET /user-scopes/:userId` | `PUT /user-scopes/:userId`

### `schools`

`GET /` | `GET /:id` | `POST /` | `PUT /:id`

### `timetable`

`GET /preview-periods` | `POST /config` | `GET /active` | `GET /my-schedule` | `GET /history` | `GET /:id` | `POST /:id/assign` | `POST /:id/remove-cell` | `POST /:id/activate`

### `transport`

`GET /dashboard` | `GET /vehicles` | `GET /vehicles/:id` | `POST /vehicles` | `PUT /vehicles/:id` | `GET /drivers/available` | `POST /drivers/profile` | `POST /vehicles/:id/assign-driver` | `GET /vehicles/:id/drivers` | `GET /routes` | `GET /routes/:id` | `POST /routes` | `PUT /routes/:id` | `GET /routes/:id/stops` | `POST /routes/:id/stops` | `PUT /routes/:id/stops/:stopId` | `DELETE /routes/:id/stops/:stopId` | `PUT /routes/:id/stops/reorder` | `GET /students/enrollment-lookup` | `GET /student-assignments` | `POST /student-assignments` | `PUT /student-assignments/:id/end` | `GET /trips` | `POST /trips` | `PUT /trips/:id/start` | `PUT /trips/:id/complete` | `PUT /trips/:id/cancel` | `GET /tracking` | `GET /reports/capacity`

### `users`

`GET /` | `GET /:id` | `POST /` | `PUT /:id` | `DELETE /:id` | `POST /:id/roles` | `DELETE /:id/roles/:roleId` | `POST /:id/locations` | `GET /:id/login-access` | `POST /:id/login-access` | `PUT /:id/login-access/status` | `POST /:id/login-access/reset-password`
