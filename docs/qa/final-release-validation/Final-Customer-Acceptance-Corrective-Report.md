# Final Customer Acceptance Corrective Report — MA Al-Falah Nusantara (`ALFALAH`)

**Tanggal:** 15 Desember 2026  
**Branch Corrective:** `fix/second-customer-acceptance-corrective` (commit `44b194b`, plus `34ef5fd` untuk `migrate.ts` & `migrate-061-production.sh`)  
**Commit Production Terbaru (`main`):** `9d7b419` (cherry-pick dari `44b194b`, baseline sebelumnya `18e53c9`)  
**Deploy Frontend Hostinger:** GitHub Actions `49519823598` **success** (`https://madrasaquu.lulusinkuy.com/`, `HTTP/2 200`, bundle `assets/index-BHtBpM00.js` berisi `/documents/signed-url` & `Tab Kerja Multitasking`)  
**Live Backend Health:** `https://api-madrasaquu.lulusinkuy.com/health` → `HTTP 200` (`mode: "postgresql"`, `status: "connected"` pasca-migrasi `061`); endpoint PPDB & signed-url tanpa sesi mengembalikan `HTTP 401`.  
**Migration Ledger Production:** `61|061_student_profile_gender.sql` (**TERPASANG** oleh owner via `migrate-061-production.sh` dengan TLS `verify-full` + CA `prod-ca-2021.crt`, `158ms`, `student_profiles.gender` tersedia untuk `171` baris; backup `pre-061` `864.447` byte & `post-061` `864.589` byte mode `0600` terverifikasi `pg_restore`).  
**Status:** Release candidate `9d7b419` dan migrasi `061` aktif di production. Pengujian UI terautentikasi (`F-06`, `F-08`, `F-14`, `F-17`, `F-18`, `F-19`, `F-21`, PDF, `ALF-PST` jadwal, dan role `Bendahara`) diserahkan untuk targeted retest ChatGPT Work bersama owner. *Commercial GO* tetap menunggu hasil retest independen.

---

## 1. Ringkasan Eksekutif & Hasil Verifikasi

- **Build penuh (`npm run build`):** **LULUS** (`exit 0` — backend `tsc` + frontend `tsc && vite build && stamp-service-worker.mjs`).
- **Regression test backend (`npm run test:backend`):** **LULUS** (`332/332` test di `29` suite, `0` gagal, `0` skipped — termasuk 5 suite test baru di `packages/backend/tests/second-customer-acceptance-corrective.test.ts`).
- **PostgreSQL 17 Release Gate (`release-gate-postgres.integration.ts` pada clone `060 → 061`):** **LULUS** (`2/2` suite, `0` gagal — memverifikasi kompatibilitas pra-061, transisi idempoten `060 → 061`, persistence `gender`, `F-14` school-wide vs partial-branch scope, `F-17` & `F-19` `ASSIGNED_CLASSES`, `F-18` penolakan PPDB `TEACHER` & user tanpa izin, `F-08` signed URL + referensi dokumen + cross-tenant, serta `F-21` relasi wali PPDB atomik + pencegahan duplikasi).
- **Integritas perubahan lokal:** Seluruh perubahan lokal dan dokumen untracked milik owner/agen sebelumnya dipertahankan utuh.
- **Migrasi database baru:** Disiapkan 1 migrasi aditif opsional `packages/backend/src/db/migrations/061_student_profile_gender.sql` (`ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(20);`) untuk F-06; belum diterapkan ke production (menunggu persetujuan owner) dan kode repository dilengkapi fallback aman bila kolom belum tersedia.

---

## 2. Rekonsiliasi & Penanganan Seluruh Temuan (`F-01` – `F-21`)

| Kode | Klasifikasi Final | Akar Masalah | Perbaikan / Tindak Lanjut | Status |
|---|---|---|---|---|
| **F-01** | Rekonsiliasi Eksternal / Lulus Retest Data Baru | Data acuan lama tidak ada di backup pra-047 & pasca-060; tidak ada kehilangan akibat migrasi 048–060 | Tidak dibuka kembali; persistence data simulasi baru terbukti | **Closed / Reconciled** |
| **F-02** | Pulih Sebagian / Keterbatasan Browser Penguji | Tagihan, pembayaran (`REC-2026-00001`), dan saldo (`Rp 15.000`) berfungsi; dialog cetak tidak terekam oleh browser penguji | Tidak ada defect pada data transaksi; verifikasi PDF dicatat di daftar retest | **Verified (Data) / Retest PDF** |
| **F-03** | Konfigurasi Sekolah & Terblokir F-14 | Agenda ujian terblokir F-14; jadwal `ALF-PST` `2026/2027` belum memiliki versi aktif | F-14 diperbaiki; aktivasi jadwal cabang `ALF-PST` menunggu persetujuan owner | **Unblocked (Code) / Config Pending** |
| **F-04** | Bug Tampilan | `findSections` mengurutkan `created_at DESC` sehingga rombel `B` muncul sebelum `A` di registrasi & jadwal | Mengurutkan daftar `sections` berdasarkan `name.localeCompare` di `StudentsMasterModule.tsx` & `StudentTimetableModule.tsx` | **Fixed** |
| **F-05** | Bug Konsistensi Lokalisasi (P3) | Label Inggris bercampur (`Admission Number`, `Generate Invoices / Demands`, `Returned History`, `View Copies & Details`) | Diseragamkan ke istilah Indonesia standar di `StudentsMasterModule.tsx`, `AdmissionsModule.tsx`, `StudentFeeAssignmentModule.tsx`, `BookMasterModule.tsx`, `LibraryIssueReturnModule.tsx`, `AssetAssignmentModule.tsx` | **Fixed** |
| **F-06** | Bug Persistence Schema | `student_profiles` belum memiliki kolom `gender` pada migrasi 001–060 dan tidak dikirim/disimpan oleh `people.service.ts` & `profile.repository.ts` | Menambahkan penyimpanan `gender` di `people.service.ts` & `profile.repository.ts` (dengan fallback aman), format tampilan Indonesia di `UserProfileDrawer.tsx`, serta migrasi aditif `061_student_profile_gender.sql` | **Fixed (Migration Pending Approval)** |
| **F-07** | Bug Keterangan UI (P3) | `WorkspaceContext.tsx` mendukung unlimited tabs, namun kartu dasbor masih menampilkan `Maks. 10 Tab Aktif` | Diperbarui menjadi `Tab Kerja Multitasking` pada `DashboardModule.tsx` dan assertion di `ui-ux-module-correction.test.ts` | **Fixed** |
| **F-08** | Bug Fitur & Akses Storage Privat (P1) | `AdmissionsModule.tsx` merender lampiran hanya sebagai `<span>` teks; `/people/storage/signed-url` mewajibkan `uploaded_by === requester` | Menambahkan `storageService.getAuthorizedSignedUrl` (tenant-isolated, cek `school_storage_objects`), endpoint `POST /api/v1/admissions/applications/:id/documents/signed-url`, validasi 10 MB di UI, dan tombol buka/unduh di `AdmissionsModule.tsx` | **Fixed & Tested** |
| **F-09** | Bug Tampilan Inventaris | `OpeningStockModule.tsx` hanya membaca `prod?.category?.name || 'General'` tanpa fallback `sku?.category?.name` | Menambahkan fallback `sku?.category?.name` di `OpeningStockModule.tsx` dan hidrasi `st.sku.category` di `inventory.repository.ts` | **Fixed** |
| **F-10** | Expected Behavior / Reconciled | Penomoran aset `AST-2026-000001` berlaku per tenant | Tidak dibuka kembali; disposal `OBSOLETE` telah terverifikasi | **Closed / Reconciled** |
| **F-11** | Bug Sinkronisasi Form Awal | `AssetMasterModule.tsx` membuka modal saat `categories` belum termuat sehingga `formCategoryId` kosong walau opsi pertama terlihat | Menambahkan `useEffect` sinkronisasi awal `formCategoryId`/`formLocationId` dan placeholder eksplisit `-- Pilih Kategori --` | **Fixed** |
| **F-12** | Bug Perhitungan Konsistensi | Frontend membagi dengan `total` (25 → 4%), sedangkan `attendance.repository.ts` membagi dengan `markedCount` (1 → 100%) | Menyamakan pembagi backend di `attendance.repository.ts` menggunakan `totalExpected` (seluruh staf/roster aktif) sehingga sebelum dan sesudah refresh konsisten 4% | **Fixed & Tested** |
| **F-13** | Bug Sinkronisasi Dialog | `TeacherAssignmentsModule.tsx` memanggil `handleModalClassChange` tanpa menunggu kesiapan `selectedSessionId`/`classes` | Menambahkan `useEffect` & sinkronisasi `modalClassId` saat modal terbuka | **Fixed** |
| **F-14** | Bug Otorisasi Data Scope (P1) | `domain-authorization.middleware.ts` menolak semua user `!broad` (`ONE_LOCATION`/`SELECTED_LOCATIONS`) pada `schoolWide` (`POST /exams`), termasuk `SCHOOL_ADMIN` yang mencakup seluruh cabang aktif sekolah (`ALF-PST`) | Mengizinkan operasi `schoolWide` apabila `!broad` tetapi `locations.every(l => allowed.includes(l.id))` (mencakup semua cabang aktif sekolah); multi-branch admin parsial tetap ditolak 403 | **Fixed & Tested** |
| **F-15** | Bug Responsif Mobile 390 px | `UserProfileDrawer.tsx` tidak memiliki `min-w-0` / `break-all` pada `username` & `ID Pengguna` serta `shrink-0` pada tombol tutup | Memperbaiki layout header drawer, grid `ID Pengguna`, `break-all`, dan `shrink-0` pada tombol tutup di `UserProfileDrawer.tsx` | **Fixed** |
| **F-16** | Bug UX Role Wali | `DashboardModule.tsx` hanya memiliki tampilan khusus `isStudent`, sehingga `PARENT` melihat KPI admin dan tombol `Lihat Semua Kuitansi` (yang ditolak `fees.read`) | Menambahkan tampilan dasbor khusus `isParent` dengan pintasan `Kotak Masuk & Pengumuman` tanpa KPI/tombol operasional yang ditolak | **Fixed** |
| **F-17** | Bug Blocker Role Guru (P1) | Endpoint `/academics/sessions` dan `/locations` menolak `TEACHER` (`academic_sessions.view`/`locations.view`), serta `TeacherAssignmentsModule` gagal `Promise.all` pada `/people/staff` | Membuka akses baca `/academics/sessions` & `/locations` (yang sudah terfilter ke cabang sah user) untuk pemegang `academics.view` / `attendance.students.read` / `exams.marks.read`; menambah `.catch()` di `TeacherAssignmentsModule.tsx` | **Fixed & Tested** |
| **F-18** | Bug Kebijakan Privasi PPDB (P1) | Endpoint `GET /admissions/*` dan `Sidebar.tsx` memakai `users.view`/`academics.view` yang dimiliki `TEACHER` (`ASSIGNED_CLASSES`) | Membatasi seluruh endpoint baca PPDB & menu `admissions` ke pemegang izin pengelola PPDB (`users.create`, `users.update`, `academics.manage`, `students.class_assign`); `TEACHER` ditolak `403` dan menu disembunyikan | **Fixed & Tested** |
| **F-19** | Bug Navigasi & API Nilai Guru | `modulePermissions.ts` mewajibkan `exams.read` + `exams.marks.read` padahal `TEACHER` hanya punya `exams.marks.read` & `exams.marks.bulk`; endpoint `GET /exams` & `/structures/list` juga mewajibkan `exams.read` | Mengubah `marks_entry` di `modulePermissions.ts` menjadi `['exams.marks.read']` dan mengizinkan `exams.marks.read` (terbatas scope `ASSIGNED_CLASSES`) pada `GET /exams` & `GET /exams/structures/list` | **Fixed & Tested** |
| **F-20** | Bug Agregat Dasbor Guru | `DashboardModule.tsx` menghitung `Total Siswa Aktif` dari `GET /users` bukan dari `/people/students` yang terfilter `ASSIGNED_CLASSES` | Untuk `isTeacherOnly`, mengambil jumlah siswa dari `GET /people/students` agar konsisten dengan Data Induk Siswa | **Fixed** |
| **F-21** | Bug Alur Konversi PPDB | `admissions_convert_atomic` & `convertApplicationToStudent` belum memetakan `primary_contact_*` menjadi relasi `parent_student_relationships` | Menambahkan `ensureGuardianLinkFromApplication` di `admissions.service.ts`: mencocokkan wali existing via telepon/email sebelum membuat profil `PARENT` tanpa login dan menautkannya | **Fixed & Tested** |

---

## 3. Klarifikasi `MQ-09` & Skenario Terbuka

- **MQ-09 (First Customer UAT):** Berdasarkan `docs/ai-context/25-first-customer-uat-corrective-maintenance.md` (baris 11) dan `docs/qa/final-release-validation/Customer-Findings-Retest-Matrix.md` (baris 34), `MQ-09` adalah **ID bukti screenshot untuk `MQ-06`**, bukan skenario/bug mandiri.
- **Role Bendahara Khusus:** Katalog sistem tidak menyediakan role template `TREASURER` bawaan karena role operasional spesifik sekolah dibuat melalui `roles.manage` (otoritas `SCHOOL_DIRECTOR` / `SCHOOL_ADMIN`). Tidak perlu menambah role baru di kode atau menggunakan `SCHOOL_ADMIN` sebagai pengganti; cukup buat role `Bendahara` dengan izin `fees.*` yang relevan saat konfigurasi tenant.
- **Cetak PDF (Kuitansi, Jadwal, Rapor/Leger):** Jalur cetak web memakai `window.print()` dengan stylesheet `@media print` tanpa sidebar/navigasi. Kegagalan menangkap dialog print di browser penguji bukan defect aplikasi; retest dapat dilakukan melalui browser desktop standar (Save as PDF) atau verifikasi DOM print view.

---

## 4. File Terdampak

**Backend:**
- `packages/backend/src/middleware/domain-authorization.middleware.ts`
- `packages/backend/src/routes/admissions.routes.ts`
- `packages/backend/src/routes/exams.routes.ts`
- `packages/backend/src/routes/academic.routes.ts`
- `packages/backend/src/routes/locations.routes.ts`
- `packages/backend/src/services/storage.service.ts`
- `packages/backend/src/services/admissions.service.ts`
- `packages/backend/src/services/people.service.ts`
- `packages/backend/src/repositories/profile.repository.ts`
- `packages/backend/src/repositories/attendance.repository.ts`
- `packages/backend/src/repositories/inventory.repository.ts`
- `packages/backend/src/db/migrations/061_student_profile_gender.sql` *(migrasi aditif baru, belum diterapkan ke production)*
- `packages/backend/tests/second-customer-acceptance-corrective.test.ts` *(suite regression test baru)*
- `packages/backend/tests/ui-ux-module-correction.test.ts`

**Frontend:**
- `packages/frontend/src/components/layout/modulePermissions.ts`
- `packages/frontend/src/components/layout/Sidebar.tsx`
- `packages/frontend/src/components/profile/UserProfileDrawer.tsx`
- `packages/frontend/src/modules/admissions/AdmissionsModule.tsx`
- `packages/frontend/src/modules/academics/TeacherAssignmentsModule.tsx`
- `packages/frontend/src/modules/assets/AssetMasterModule.tsx`
- `packages/frontend/src/modules/assets/AssetAssignmentModule.tsx`
- `packages/frontend/src/modules/inventory/OpeningStockModule.tsx`
- `packages/frontend/src/modules/dashboard/DashboardModule.tsx`
- `packages/frontend/src/modules/students/StudentsMasterModule.tsx`
- `packages/frontend/src/modules/timetable/StudentTimetableModule.tsx`
- `packages/frontend/src/modules/fees/StudentFeeAssignmentModule.tsx`
- `packages/frontend/src/modules/library/BookMasterModule.tsx`
- `packages/frontend/src/modules/library/LibraryIssueReturnModule.tsx`

---

## 5. Status Migrasi Production & Konfigurasi `ALFALAH`

1. **Migration Production `060 → 061` (SELESAI):**
   - Telah dijalankan oleh owner via [migrate-061-production.sh](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/packages/backend/scripts/migrate-061-production.sh) dengan TLS `verify-full` + `prod-ca-2021.crt`:
   - Backup `pre-061`: `madrasaqu-production-pre-061-20261215-180311.dump` (`864.447` byte, `0600`, terverifikasi).
   - Ledger akhir: `61|061_student_profile_gender.sql` (`158ms`, `student_profiles.gender` tersedia, `171` baris aman).
   - Backup `post-061`: `madrasaqu-production-post-061-20261215-180311.dump` (`864.589` byte, `0600`, terverifikasi).
2. **Konfigurasi Jadwal `ALFALAH` (`ALF-PST 2026/2027`) & Custom Role `Bendahara` (UNTUK SESI RETEST):**
   - Persetujuan owner berlaku untuk mengaktifkan jadwal uji `ALF-PST 2026/2027` pada kelas/rombel simulasi serta membuat custom role `Bendahara` melalui `Pengaturan Peran & Hak Akses` (`roles.manage`) dengan izin keuangan minimal (`fees.*`), tanpa memakai `SCHOOL_ADMIN` dan tanpa mengubah tenant lain.
   - Panduan lengkap targeted retest telah disiapkan di [Second-Customer-Acceptance-Retest-Handover-ALFALAH-ChatGPT-Work.md](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/docs/qa/final-release-validation/Second-Customer-Acceptance-Retest-Handover-ALFALAH-ChatGPT-Work.md).

---

## 6. Daftar Retest Khusus untuk ChatGPT Work (Setelah Deploy Release Candidate)

1. **F-18 (PPDB Guru):** Login akun `TEACHER` → pastikan menu `PPDB & Calon Siswa` tidak tampil di sidebar/pencarian global dan endpoint PPDB menolak akses.
2. **F-08 (Dokumen PPDB):** Login `SCHOOL_ADMIN` → buka `PPDB & Calon Siswa` → klik tombol nama dokumen PDF pada `APP-2026-0001-27FD` → pastikan berkas terbuka/terunduh dengan isi PDF yang utuh.
3. **F-21 (Relasi Wali PPDB):** Terima pengajuan PPDB baru yang mencantumkan wali → cek Data Induk Siswa → pastikan kolom wali menampilkan nama & relasi wali pengajuan tanpa duplikasi akun wali.
4. **F-14 & F-19 & C-03 (Agenda Ujian & Nilai Guru):** Login `SCHOOL_ADMIN` → buat agenda ujian `DRAFT` pada tahun aktif 2026/2027 (`ALF-PST`) → atur struktur mapel/jadwal → login `TEACHER` → buka `Input Nilai & Asesmen Guru` dari sidebar → input nilai kelas yang ditugaskan → cek leger & cetak rapor (`SCHOOL_ADMIN`).
5. **F-17 & F-20 (Presensi & Dasbor Guru):** Login `TEACHER` → buka `Presensi Harian Siswa` → pastikan Tahun Ajaran `2026/2027` dan Cabang `ALF-PST` termuat dan tombol simpan aktif untuk kelas tugas; cek `Allocation Matrix` vs `My Teaching Responsibilities`; cek `Total Siswa Aktif` di dasbor guru menampilkan `1` (konsisten dengan direktori).
6. **F-12 (Presensi Staf):** Tandai 1 dari 25 staf sebagai `Present` → simpan dan lakukan refresh penuh → pastikan persentase konsisten (`4%`) sebelum dan sesudah refresh.
7. **F-09, F-11, F-13, F-15, F-16:** Cek kategori SKU `[UAT-SIM] ATK` di Saldo Awal Stok (`ATK`, bukan `General`), buat aset baru langsung saat modal dibuka, buka dialog penugasan guru pada kelas awal, buka panel profil di viewport 390 px (ID panjang terbungkus rapi, tombol tutup terjangkau), dan cek dasbor `PARENT` tidak lagi menampilkan tombol kuitansi yang ditolak `fees.read`.
8. **F-04, F-05, F-06, F-07:** Cek urutan rombel `A` sebelum `B`, label Indonesia, penyimpanan default `Laki-laki` di Dimensi Akademik (setelah migrasi 061), dan keterangan `Tab Kerja Multitasking` di dasbor.
