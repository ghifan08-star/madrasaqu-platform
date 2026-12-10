# First Customer UAT Corrective Maintenance — Register, Audit & Handover

**Branch:** `fix/first-customer-uat-corrective` (dari `main` `fb010e5`)  
**Tenant Referensi Production (Read-Only):** `MA Al-Falah Nusantara` (`school_code: ALFALAH`, `school_id: 54bac693-9610-4c2c-9114-cdacd8bad541`, kampus `ALF-PST`, tahun ajaran `2026/2027`)  
**Kebijakan:** Perbaikan di branch lokal; **belum di-push / belum di-deploy**; **tidak ada mutasi database production**.

---

## 1. UAT Corrective Maintenance Register (`MQ-01` – `MQ-17`)

> Catatan: `MQ-09` adalah ID bukti screenshot untuk `MQ-06`, bukan temuan terpisah.

| ID | Area / Ringkasan | Akar Masalah Terbukti | Lapisan & File Utama | Perubahan | Status | Bukti Uji |
|---|---|---|---|---|---|---|
| **MQ-01** | Profil wali tanpa login tetap meminta username | Validasi/UI form wali masih mewajibkan `username`/kredensial meski toggle akses login mati; backend `createParent` juga punya referensi `relationshipType` pada audit log | FE `ParentsMasterModule.tsx`; BE `people.service.ts`, `people.routes.ts` | Memisahkan form profil wali & relasi siswa dari aktivasi login; validasi kredensial hanya jika akses login aktif | **Verified** | PG `uat-pg-verify.ts` + Browser Check 7 (`PASS`) |
| **MQ-02** | `Create Fee Head` ditolak `fees.heads.create` | Migrasi `025_fees_permissions.sql` mendaftarkan catalog permission tanpa grant default ke `SCHOOL_DIRECTOR` / `SCHOOL_ADMIN`; UI form tidak memberi peringatan izin sebelum diisi | BE `fees.repository.ts` (PG support); FE `FeeHeadsModule.tsx` | Pertahankan RBAC (tanpa bypass Director); tambah banner peringatan izin di UI; jalur sah via role operasional (`roles.manage`) | **Configuration Required / Verified** | PG `uat-pg-verify.ts` (403 negatif + role `OPS` 201) + `npm run test:backend` |
| **MQ-03** | Kategori buku terlihat terpilih tetapi form minta pilih ulang | State `<Select>` kategori buku tidak sinkron dengan opsi default / placeholder pada `BookMasterModule.tsx` | FE `BookMasterModule.tsx` | Sinkronkan nilai controlled `<Select>` dan opsi kategori pada form tambah buku | **Verified** | Browser Check 4 (`PASS`) |
| **MQ-04** | Identitas anggota perpustakaan `undefined` & transportasi `Student User` | Repository PG/hidrasi relasi `member -> user/student` dan `transport assignment -> student` tidak melakukan join/hydration nama lengkap | BE `library.repository.ts`, `transport.repository.ts`; FE `LibraryIssueReturnModule.tsx` | Tambah hidrasi `user`/`student_profile` di PG & fallback nama bersih di FE/BE; transaksi `LIB-2026-000001` tidak diubah | **Verified** | PG `uat-pg-verify.ts` (`MEM-2026-0001` & transport) + Browser Check 4 & 5 (`PASS`) |
| **MQ-05** | Roster presensi siswa & guru/staf kosong setelah impor | Query roster presensi & PG repository membaca/menulis tidak konsisten (missing PG path / filter enrollment & branch scope) | BE `attendance.repository.ts`, `academic.repository.ts`; FE `StudentAttendanceModule.tsx`, `StaffAttendanceModule.tsx` | Lengkapi query PG `student_academic_enrollments` & `user_location_access` + filter sesi/cabang/kelas/seksi | **Verified** | PG `uat-pg-verify.ts` + Browser Check 2 (`PASS`) |
| **MQ-06** *(bukti MQ-09)* | Penempatan rombel tidak konsisten & `Unknown Student` | Urutan `class_sections` terbalik (`B` sebelum `A`), hidrasi nama siswa kosong (`Unknown Student`), dan perbedaan `student_profiles` vs `student_academic_enrollments` | BE `academic.repository.ts`, `academic.service.ts`; FE `StudentAssignmentModule.tsx` | Perbaiki sort `numeric_order` / `section.name`, hidrasi nama siswa, guard duplicate enrollment, dan sinkronisasi transfer | **Verified** | PG `uat-pg-verify.ts` + Browser Check 3 (`PASS`) |
| **MQ-07** | `Add New User` memilih `SaaS Super Admin` sebagai default | `UsersModule.tsx` tidak menyaring `user_type` dan `role` platform (`SUPER_ADMIN`) pada konteks sekolah | FE `UsersModule.tsx`; BE `user.service.ts` | Default dropdown kosong (`""`), filter `ut.code !== 'SUPER_ADMIN'` dan `r.code !== 'SUPER_ADMIN'` di konteks sekolah; backend tetap menolak assignment platform | **Verified** | PG `uat-pg-verify.ts` + Browser Check 7 re-verify (`PASS`) |
| **MQ-08** | Dialog penugasan guru: label `Section`, mapel `()`, kandidat non-guru | Hidrasi label kelas-seksi-mapel di PG (`academic.repository.ts`) dan filter kandidat guru berdasarkan `user_type` `TEACHER` | BE `academic.repository.ts`; FE `TeacherAssignmentsModule.tsx` | Tampilkan `Matematika (MTK)` & `Section A/B` jelas; filter kandidat guru sesuai rule bisnis | **Verified** | PG `uat-pg-verify.ts` + Browser Check 3 (`PASS`) |
| **MQ-10** | PPDB `Save Enquiry` menutup dialog tetapi daftar nol | `admissions.repository.ts` & `admissions.service.ts` belum konsisten menulis/membaca PG + filter tenant/lokasi | BE `admissions.repository.ts`, `admissions.service.ts`; FE `AdmissionsModule.tsx` | Lengkapi PG persistence `admission_enquiries` dan error handling UI agar tidak mengklaim sukses palsu | **Verified** | PG `uat-pg-verify.ts` + Browser Check 6 (`PASS`) |
| **MQ-11** | `Save Draft` pengumuman ditolak `communication.create` | Migrasi `026_domain_permissions.sql` catalog-only tanpa grant default; UI kurang informatif | BE `communication.repository.ts`; FE `ComposeCommunicationModule.tsx` | PG persistence penuh + banner izin di UI; role operasional sah dapat membuat draft | **Configuration Required / Verified** | PG `uat-pg-verify.ts` (403 negatif + role `OPS` 201) |
| **MQ-12** | Onboarding flash `0/6`, info 10 tab vs 26 workspace, kategori ATK tampil `General` | State loading awal wizard menampilkan `0/6` sebelum fetch selesai; `inventory.repository.ts` tidak menghidrasi `sku.product.category` | FE `SchoolSetupWizard.tsx`, `DashboardModule.tsx`; BE `inventory.repository.ts`, `inventory.service.ts` | Loading state `"Memuat status data sekolah..."` sebelum data siap; hidrasi `inventory_categories` (`ATK`) pada `getStock` | **Verified** | Browser Check 1 & 8 (`PASS`) + PG `uat-pg-verify.ts` |
| **MQ-13** | `Save` agenda ujian ditolak `exams.create` | Migrasi `026_domain_permissions.sql` catalog-only tanpa grant default; UI kurang informatif | BE `exams.repository.ts`; FE `ExamMasterModule.tsx` | PG persistence penuh + banner izin di UI; role operasional sah dapat membuat agenda ujian | **Configuration Required / Verified** | PG `uat-pg-verify.ts` (403 negatif + role `OPS` 201) |
| **MQ-14** | Pratinjau impor ulang 3 NIS existing tampil 3 valid / 0 invalid | Preview smart-import memang perlu mendeteksi duplikat NIS terhadap data existing sekolah | BE `smart-import.service.ts` / `people.service.ts` | Deteksi konflik/duplikat NIS pada preview sebelum eksekusi | **Verified** | PG `uat-pg-verify.ts` |
| **MQ-15** | Presensi `Present` kembali `Not Marked` setelah muat ulang | `attendance.repository.ts` & tanggal/sesi query PG tidak konsisten + optimistic UI state | BE `attendance.repository.ts`; FE `StudentAttendanceModule.tsx` | Simpan persisten ke `user_attendance` di PG, verifikasi reload & logout/login & backend restart | **Verified** | PG `uat-pg-verify.ts` (incl. restart) + Browser Check 2 (reload + re-login `PASS`) |
| **MQ-16** | Daftar pengemudi transportasi kosong | Prasyarat bisnis sah: pengemudi wajib memiliki sertifikasi aktif (`transport_drivers`), bukan bug filter | BE `transport.repository.ts`; FE `DriverStaffModule.tsx` | Pertahankan syarat sertifikasi; lengkapi PG flow `+ Certify Transport Driver` & assign driver | **Expected Behavior / Verified** | PG `uat-pg-verify.ts` + Browser Check 5 (`PASS`) |
| **MQ-17** | Aktivasi akun siswa gagal: `Selected location is missing a configured School ID` | Lokasi `ALF-PST` memiliki `school_id_code = null` dan resolusi School ID pada `createUserLoginAccess` tidak fallback ke `schools.school_code` milik tenant yang sama | BE `user.service.ts`; FE `StudentsMasterModule.tsx` | Resolve `location.school_id_code || school.school_code` secara aman dalam tenant yang sama; uji aktivasi + login portal siswa | **Verified** | PG `uat-pg-verify.ts` (`school_id_code: null` -> aktivasi + login siswa `200 OK`) |

---

## 2. Audit Repository PostgreSQL & Service Terkait

Seluruh repository yang terkait cakupan UAT telah memiliki jalur PostgreSQL (`this.pg` / `getCloudDatabaseClient()`) dan diuji terhadap PostgreSQL 17 lokal (`madrasaqu_uat_test`, skema `001`–`045`):
- `db/client.ts` (`PostgresDatabaseClient.updateWhere`)
- `academic`, `admissions`, `asset`, `attendance`, `communication`, `exams`, `extended-records`, `fees`, `inventory`, `library`, `profile`, `taxonomy`, `transport`, `timetable` (sudah via `getCloudDatabaseClient()`).

---

## 3. Proposal Migrasi Aditif PostgreSQL (Membutuhkan Persetujuan Owner)

Selama pengujian PG murni (`001`–`045`) di `madrasaqu_uat_test`, ditemukan gap antara `seed.ts` (in-memory) dan skema migrasi PostgreSQL:
1. **Catalog `permissions` belum menyertakan:**
   - `users.manage_login` (`30000000-0000-0000-0000-000000000035`)
   - `library.*` (`000140`–`000149`)
   *(Pada uji lokal `madrasaqu_uat_test`, baris tersebut dimasukkan manual via `psql` agar sesuai ID `seed.ts`.)*
2. **Keputusan Kebijakan Role (`MQ-02`, `MQ-11`, `MQ-13`):**
   - Migrasi `025_fees_permissions.sql` dan `026_domain_permissions.sql` hanya mengisi tabel `permissions`, dengan `0` baris pada `role_permissions` untuk `fees.heads.create`, `communication.create`, `exams.create`, `attendance.students.read/update`.
   - `SCHOOL_DIRECTOR` dan `SCHOOL_ADMIN` sudah memiliki `roles.view` & `roles.manage` untuk membuat role operasional (mis. Bendahara/Admin TU). Owner perlu memutuskan apakah default role tertentu juga diberi grant otomatis via migrasi aditif `role_permissions`.

---

## 4. Rencana Rekonsiliasi Read-Only `ALFALAH` (Production)

Snapshot read-only (`/tmp/alfalah_ro_snapshot.json`) mengonfirmasi:
- `144` siswa tercatat (`AF-26-001` / `Adelia Arunadipa`, `user_id: 1417ac3a-2c01-461f-8f95-edfe5194888a`, `student_profile.id: 7be46ee4-bd79-4565-ad0d-c0885dc9e269`, data induk `Kelas 10` / `Section A`, `2026/2027`).
- `ALF-PST` (`931f7472-5e94-4430-903d-1e60ed907794`) memiliki `school_id_code: null`.
- Endpoint `/academics/enrollments` dan modul PG lain di production sebelum deploy mengembalikan `200 []` karena jalur PG belum lengkap saat itu.

**Langkah rekonsiliasi setelah backend terverifikasi & disetujui owner:**
1. Ambil backup terenkripsi database production terlebih dahulu.
2. Jalankan query **read-only** pada PostgreSQL production untuk `school_id = '54bac693-9610-4c2c-9114-cdacd8bad541'` guna menghasilkan tabel rekonsiliasi per siswa (`NIS`, `Student ID`, `Universal ID`, `Rombel data induk`, `Enrollment aktif`, `Tahun ajaran`, `Cabang`, `Status`, `Ketidaksesuaian`, `Rekomendasi koreksi`) atas 48 entri penempatan yang dilaporkan reviewer.
3. Backfill `locations.school_id_code = 'ALFALAH'` pada `ALF-PST` hanya setelah persetujuan owner.
4. Jangan mereset tenant, mengulang impor, atau mengubah transaksi `LIB-2026-000001`, `SIM-ATK-001`, `PO-2026-225081`, `AST-2026-000001`, `SIM-ARM-01`, `SIM-RTE-01`.

---

## 5. Hasil Verifikasi Akhir

- `npm run build`: **LULUS** (`exit 0`, backend `tsc` + frontend `tsc && vite build && stamp-service-worker`).
- `npm run test:backend`: **LULUS** (`310/310` test lulus di `28` suite, `0` gagal).
- `uat-pg-verify.ts` (PostgreSQL 17 lokal `127.0.0.1:55434/madrasaqu_uat_test`, non-Demo, termasuk backend restart): **LULUS** (`pass 1, fail 0`).
- Browser Lokal Non-Demo (`http://localhost:5173/`, tenant `UAT-828764` / `admin.uat.828764`): **8/8 Check LULUS** (termasuk reload & logout/login persistence pada Presensi dan re-verifikasi penghilangan `Platform Super Admin` di `Add Universal User`).
