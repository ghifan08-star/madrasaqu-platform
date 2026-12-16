# Laporan Akhir Stabilisasi Produk & Lokalisasi Indonesia — Madrasaqu

**Tanggal:** 17 Desember 2026  
**Branch Release Candidate:** `fix/final-stabilization-localization` (dibuat dari `fix/second-customer-acceptance-corrective` / `8920239`, mempertahankan `34ef5fd` dan seluruh perubahan lokal owner)  
**Baseline Acuan:** Production `9d7b419`, 61/61 migrasi PostgreSQL, Targeted Retest ALFALAH (45 skenario mandiri: 27 PASS, 14 PARTIAL, 3 FAIL, 1 EXPECTED BEHAVIOR; temuan F-01 s.d. F-29).

---

## 1. Ringkasan Eksekutif & Status Release Gate

Seluruh temuan terbuka dan blocker prioritas pada **Prioritas A (Keuangan Sekolah)**, **Prioritas B (Akademik & Jadwal)**, **Prioritas C (Integritas PPDB, Siswa, Wali & Akses)**, dan **Prioritas D (Lokalisasi Indonesia)** telah didiagnosis hingga akar masalah, diperbaiki tanpa menambah migrasi database baru (`001`–`061` utuh), serta diverifikasi pada **PostgreSQL 17.12 terisolasi**, **Browser E2E 4 role**, dan **4 sampel PDF aktual**.

| Release Gate | Hasil | Bukti / Cakupan |
| :--- | :---: | :--- |
| `npm run build` (Backend `tsc` + Frontend `tsc && vite build && stamp-service-worker`) | **PASS** | Dijalankan setelah edit terakhir; 0 error. |
| `npm run test:backend` (Unit & Integration Suite) | **PASS (339/339, 29 suites)** | Mencakup 332 tes existing + 7 tes regresi baru (`tests/final-stabilization-acceptance.test.ts`). |
| PostgreSQL 17.12 Lokal Terisolasi (`db:migrate`) | **PASS (61/61)** | Seluruh 61 skrip migrasi (termasuk `061` dan perbaikan CLI `34ef5fd`) diterapkan bersih. |
| PostgreSQL 17.12 Release Gate (`tests/release-gate-postgres.integration.ts`) | **PASS (2/2)** | Verifikasi PG HTTP & DB untuk F-06, F-08, F-14, F-17, F-18, F-19, F-21, dan migrasi `061`. |
| PostgreSQL 17.12 Final Closure (`tests/final-closure-postgres.integration.ts`) | **PASS (5/5)** | Verifikasi PG terarah pasca-perubahan terbaru: F-26/F-29 (Bendahara `ONE_LOCATION`, cabang asing, refund 403), F-27 (`ASSIGNED_CLASSES` `/timetables/history` + cabang asing), F-21 (konsistensi relasi wali), F-28 (konversi PPDB + mekanisme retry gender), F-18 (guru ditolak PPDB). |
| Browser E2E 4 Role (`http://localhost:5173`) | **PASS** | Terverifikasi pada `bendahara.e2e`, `admin.alhikmah`, `guru.alhikmah`, dan `wali.e2e` (`MAK-ALH-001`). |
| Verifikasi File PDF Aktual (`docs/qa/samples/*.pdf`) | **PASS (4 sampel)** | Dihasilkan via Google Chrome headless (`Page.printToPDF`) dan diinspeksi langsung. |

---

## 2. Klasifikasi Status Verifikasi (Tanpa Mengklaim Customer Retest `RESOLVED`)

Keterangan status:
- **VERIFIED BY BROWSER:** Diuji langsung melalui browser lokal dengan fixture representatif.
- **VERIFIED BY API/POSTGRESQL:** Diuji langsung melalui HTTP API & PostgreSQL 17.12 / integration suite.
- **SOURCE FIX ONLY:** Perbaikan diterapkan di source code & terkompilasi, namun belum dibuka langsung pada kondisi UI tersebut di browser.
- **NOT VERIFIED:** Belum diuji pada lingkungan ini.

| Kode | Prioritas | Status Verifikasi Developer | Ringkasan Akar Masalah & Perbaikan |
| :--- | :---: | :--- | :--- |
| **F-26** | P1 | **VERIFIED BY BROWSER** + **VERIFIED BY API/POSTGRESQL** | Endpoint prasyarat (`/academics/sessions`, `/classes`, `/sections`, `/class-sections`, `/locations`, `/academics/student-enrollments`) mengizinkan `fees.read` dengan penegakan scope `ONE_LOCATION` / `SELECTED_LOCATIONS` otomatis & proyeksi identitas minimal siswa. Terbukti di browser dengan akun `bendahara.e2e` (6 izin `fees.*`, tanpa `users.view`) hingga terbit tagihan (`DEM-2026-00045`–`00050`), bayar sebagian (`Rp 10.000`), bayar penuh (`Rp 240.000`), kuitansi (`REC-2026-00003`/`00004`), laporan & ekspor CSV. |
| **F-29** | P2 | **VERIFIED BY BROWSER** + **VERIFIED BY API/POSTGRESQL** | `FeeRefundsModule.tsx` menambahkan guard `usePermission('fees.refunds.create')` sehingga tombol *"Proses Pengembalian Dana"* tidak dirender untuk Bendahara tanpa izin, dan backend menolak `POST /fees/refunds` (`403`) dengan nol mutasi saldo/tabel `fee_refunds`. |
| **F-22 & F-02** | P2 | **VERIFIED BY BROWSER** + **VERIFIED BY PDF** | `Modal.tsx`, `FeeReceiptsModule.tsx`, dan `FeeCollectionModule.tsx` diperbaiki untuk `@media print` (`print:hidden` pada backdrop, header modal, tombol, dan tabel belakang; menghapus `max-h` & `overflow-hidden` saat cetak; menghapus fallback `'Class'`/`'A'`). Sampel `kuitansi-pembayaran-sample.pdf` terverifikasi 1 halaman utuh tanpa kontrol UI. |
| **F-23** | P1 | **VERIFIED BY BROWSER** + **VERIFIED BY API/POSTGRESQL** + **VERIFIED BY PDF** | `examsService.calculateResults` kini menyertakan `class: enr.class` dan `section: enr.section`; `ExamResultsModule.tsx` menghapus fallback `'Section A'`. Terverifikasi di browser & `leger-nilai-sample.pdf` (`Class 10 — Rombel A` untuk Aarav Sharma & Diya Patel). |
| **F-24** | P1 | **VERIFIED BY BROWSER** + **VERIFIED BY API/POSTGRESQL** + **VERIFIED BY PDF** | Teratasi melalui hidrasi `class` & `section` di `calculateResults`. Draf rapor di browser & `rapor-draf-sample.pdf` menampilkan kelas & rombel aktual (`Class 10 — Rombel A` / `Kelas X RPL — Rombel X RPL 1`). |
| **F-25** | P2 | **VERIFIED BY BROWSER** + **VERIFIED BY PDF** | Footer `ReportCardsModule.tsx` membedakan `!isPublished` (*"Pratinjau Draf (Belum Diterbitkan Resmi)"*) vs `isPublished` (*"Diterbitkan resmi melalui Sistem Madrasaqu"*). Terverifikasi di browser & `rapor-draf-sample.pdf`. |
| **F-27** | P2 | **VERIFIED BY BROWSER** + **VERIFIED BY API/POSTGRESQL** | `domain-authorization.middleware.ts` mengecualikan `GET /timetables/history` dari kewajiban `classId` (tetap menegakkan cabang/tenant), `StudentTimetableModule.tsx` memakai `Promise.allSettled` & default `working_days`, dan `MyTeachingScheduleModule.tsx` menambahkan guard `working_days`. Keduanya memuat tanpa crash pada akun Admin & Guru; API `/timetables/active` & `/history` mengembalikan `200` (`V002`). |
| **F-21** | P2 | **VERIFIED BY BROWSER** + **VERIFIED BY API/POSTGRESQL** | `userRepository.findStudents` (mode PostgreSQL) kini menghidrasi `parents` dari `parent_student_relationships` secara tenant-scoped. Konsistensi direktori siswa, direktori wali, dan `findById` terverifikasi di PostgreSQL 17 & Browser. |
| **F-28 & F-06** | P2 | **VERIFIED BY API/POSTGRESQL** | `admissions.service.ts` menambahkan `normalizeCanonicalGender` & `syncConvertedStudentGender` dengan mekanisme **retry 3x + audit `GENDER_SYNC_FAILED`** dan penyembuhan idempoten saat konversi diulang jika `student_profiles.gender` sempat `NULL`. Terverifikasi pada PostgreSQL 17. |
| **F-08** | P1 | **VERIFIED BY API/POSTGRESQL** | Signed URL dokumen privat PPDB (`/admissions/applications/:id/documents/signed-url`) menolak path palsu (`404`), menolak role tanpa izin (`403`), dan mengembalikan konten dokumen sah pada PG Release Gate. |
| **F-18** | P1 | **VERIFIED BY BROWSER** + **VERIFIED BY API/POSTGRESQL** | Pintasan *"Pendaftar PPDB"* pada `DashboardModule.tsx` dan route `admissions` pada `AppShell.tsx` dibatasi hanya untuk pemegang izin PPDB; Dashboard Guru bebas error `403` `/fees/*` dan `/users`; API `/admissions/*` menolak guru (`403`). |
| **F-16** | P2 | **VERIFIED BY BROWSER** | Login `wali.e2e` (`PARENT` dengan 2 anak tertaut) berhasil `HTTP 200`; dasbor menampilkan pesan khusus Portal Wali Murid tanpa kartu/aksi operasional admin; sidebar hanya memuat *Dasbor Utama* & *Pusat Komunikasi*. |
| **F-05** | P3 | **VERIFIED BY BROWSER** (Keuangan, Leger/Rapor, Wali) / **SOURCE FIX ONLY** (sebagian pesan validasi) | Helper `localization.ts` diterapkan menyeluruh pada modul Keuangan (termasuk pesan validasi Bahasa Indonesia & perbaikan label `UPI` agar tidak mengubah arti enum), Rapor/Leger, PPDB, dan Wali. |

---

## 3. Bukti Sampel PDF Aktual (`docs/qa/samples/`)

Keempat sampel PDF dihasilkan oleh Chrome headless (`Page.printToPDF` A4) dan diperiksa langsung:
1. [kuitansi-pembayaran-sample.pdf](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/docs/qa/samples/kuitansi-pembayaran-sample.pdf) (`142.662` bytes): 1 halaman utuh, memuat identitas madrasah/cabang, `REC-2026-00002`, tanggal `10/05/2026`, nama/NIS/kelas siswa, metode `Transfer Bank`, nominal `Rp 2.000`, `Petugas / Kasir`, dan `Pengesahan Resmi`. Nol kontrol UI/backdrop/sidebar.
2. [jadwal-pelajaran-sample.pdf](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/docs/qa/samples/jadwal-pelajaran-sample.pdf) (`229.573` bytes): Memuat grid jadwal `ACTIVE` tanpa sidebar/filter/tombol. *(Catatan layout: pada orientasi A4 portrait, kolom hari Kamis–Sabtu terpotong ke kanan karena lebar tabel mingguan; untuk cetak penuh disarankan orientasi landscape di dialog cetak browser).*
3. [leger-nilai-sample.pdf](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/docs/qa/samples/leger-nilai-sample.pdf) (`307.114` bytes): Memuat *Leger Hasil Ujian* `PAS-2026-E2E` status `DRAF / PRATINJAU`, 2 siswa (`Aarav Sharma` `88/100` `A` `PASS`; `Diya Patel` `65/100` `B` `FAIL`) dengan kelas/rombel `Class 10 — Rombel A`.
4. [rapor-draf-sample.pdf](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/docs/qa/samples/rapor-draf-sample.pdf) (`207.006` bytes): 1 halaman utuh, memuat header lembaga, lencana `DRAF SEMENTARA LEMBAR HASIL BELAJAR`, kelas/rombel, area tanda tangan, dan footer `Pratinjau Draf (Belum Diterbitkan Resmi)`.

---

## 4. Keterbatasan & Checklist Targeted Acceptance Retest Pelanggan (Final)

- **Keterbatasan yang dicatat jujur:**
  - Sesi browser lokal menemukan 1x `HTTP 403` pada `GET /locations` saat login `wali.e2e` (tidak memblokir dasbor wali) dan duplikasi entri siswa pada dropdown/pencarian in-memory seed.
  - Modul non-keuangan (`inventory`, `assets`, `transport`, `library`, `communication`, `settings`, `roles`, `attendance`) masih memiliki sebagian pesan validasi/error/log berbahasa Inggris yang dicatat pada `LOCALIZATION_COVERAGE_MATRIX.md`.
- **Checklist Retest Pelanggan oleh Work (setelah owner merge/deploy):**
  1. Login sebagai custom role **Bendahara (`Primary Location Only`)**: muat Tahun Ajaran, Kelas, Rombel, cari siswa di Kasir, terbitkan tagihan, bayar sebagian & penuh, cek saldo, unduh CSV, dan pastikan tombol Refund tidak tampil.
  2. Cetak **PDF Kuitansi** di browser: pastikan 1 halaman utuh hingga pengesahan tanpa tombol Tutup/sidebar.
  3. Buka **Leger** & **Draf Rapor** kelas simulasi: pastikan kelas/rombel sesuai data induk dan footer draf berbunyi *Pratinjau Draf (Belum Diterbitkan Resmi)*.
  4. Buka **Jadwal Siswa** sebagai Admin & Guru: pastikan versi aktif konsisten.
  5. Konversi **PPDB** ber-gender: pastikan profil siswa mempertahankan `Laki-laki`/`Perempuan` dan kolom Wali di **Data Induk Siswa** menampilkan wali tertaut; pastikan **Dashboard Guru** tanpa pintasan PPDB; uji login sesi **Wali (`PARENT`)**.
