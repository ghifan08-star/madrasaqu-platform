# Targeted Retest Handover — Second Independent Customer Acceptance (`ALFALAH`)

**Untuk:** Agen Independen **ChatGPT Work** (melanjutkan percakapan acceptance `ALFALAH` existing)  
**Tanggal Handover:** 15 Desember 2026 WIB  
**URL Aplikasi Live:** `https://madrasaquu.lulusinkuy.com/`  
**Tenant Uji:** `MA Al-Falah Nusantara` (`ALFALAH` / `ALF-PST` / `2026/2027`)  
**Commit Production Live (`main`):** **`9d7b419`** *(frontend Hostinger deploy `49519823598` **success**; backend Render `/health` `HTTP 200` PostgreSQL `connected`)*  
**Migration Ledger Production:** **`61`** (`061_student_profile_gender.sql` terpasang dan terverifikasi pada 15 Desember 2026)  
**Prinsip Pelaporan:** Jangan mengubah status UAT independen sebelumnya menjadi `PASS` secara sepihak; uji ulang hanya temuan terdampak (`F-01`–`F-21`) dan skenario yang sebelumnya `PARTIAL` / `FAIL` / `BLOCKED` / `NOT TESTED`. *Commercial GO* tetap berada pada owner setelah hasil retest independen.

---

## 1. Bukti Perbaikan & Pengujian Developer (Pra-Retest)

- **`npm run build`:** **PASS** (`exit 0`; bundle live `assets/index-BHtBpM00.js` di Hostinger terverifikasi mengandung `/documents/signed-url` dan `Tab Kerja Multitasking`).
- **`npm run test:backend`:** **PASS** (`332/332` test di `29` suite, `0` gagal).
- **PostgreSQL 17 Release Gate (`release-gate-postgres.integration.ts`, clone `060 → 061`):** **PASS** (`2/2` suite, `0` gagal) untuk `F-06`, `F-08`, `F-14`, `F-17`, `F-18`, `F-19`, `F-21`, termasuk negative cases (`empty scope`, `partial branch scope`, `unassigned class`, `cross-tenant`).
- **Migration Production `060 → 061`:** Berhasil dijalankan oleh owner (`158ms`, `student_profiles.gender` tersedia untuk `171` baris, backup `pre-061` & `post-061` mode `0600` terverifikasi `pg_restore`).

---

## 2. Status Ringkas Seluruh Temuan `F-01` – `F-21`

| Kode | Status Perbaikan Developer | Keterangan untuk Retest |
|---|---|---|
| **F-01** | Closed / Reconciled | Rekonsiliasi backup historis selesai; tidak perlu dibuka ulang. |
| **F-02** | Data Verified / Retest PDF | Transaksi & saldo `REC-2026-00001` pulih; retest cetak PDF kuitansi. |
| **F-03** | Code Unblocked / Config Needed | F-14 diperbaiki; lanjutkan konfigurasi jadwal uji `ALF-PST` & retest ujian→rapor. |
| **F-04** | Fixed (`9d7b419`) | Urutan rombel `A` sebelum `B` diselaraskan di registrasi siswa & jadwal. |
| **F-05** | Fixed (`9d7b419`) | Label Inggris yang tersisa diseragamkan ke istilah Indonesia standar. |
| **F-06** | Fixed (`9d7b419` + `061`) | Default `Laki-laki` kini tersimpan ke `student_profiles.gender` di PostgreSQL. |
| **F-07** | Fixed (`9d7b419`) | Keterangan dasbor diperbarui menjadi `Tab Kerja Multitasking`. |
| **F-08** | Fixed (`9d7b419`) | Lampiran PPDB kini berupa tombol buka/unduh berizin via signed URL privat (`<= 10 MB`). |
| **F-09** | Fixed (`9d7b419`) | Kategori SKU pada Saldo Awal Stok membaca `prod.category` / `sku.category` (`ATK`). |
| **F-10** | Closed / Reconciled | Penomoran aset per tenant & disposal `OBSOLETE` telah lulus. |
| **F-11** | Fixed (`9d7b419`) | Pilihan awal kategori aset disinkronkan dengan placeholder `-- Pilih Kategori --`. |
| **F-12** | Fixed (`9d7b419`) | Pembagi persentase presensi staf disamakan (`totalExpected`, mis. 1/25 = `4%`). |
| **F-13** | Fixed (`9d7b419`) | Dialog penugasan guru otomatis memuat rombel & mapel untuk kelas awal. |
| **F-14** | Fixed (`9d7b419`) | `SCHOOL_ADMIN` yang mencakup seluruh cabang aktif (`ALF-PST`) dapat membuat agenda ujian. |
| **F-15** | Fixed (`9d7b419`) | Panel profil mobile `390 px` membungkus `username`/`ID Pengguna` dan menjaga tombol tutup. |
| **F-16** | Fixed (`9d7b419`) | Dasbor `PARENT` menampilkan kartu wali khusus tanpa tombol kuitansi yang ditolak `fees.read`. |
| **F-17** | Fixed (`9d7b419`) | Guru `ASSIGNED_CLASSES` memuat tahun ajaran `2026/2027`, cabang `ALF-PST`, & Allocation Matrix. |
| **F-18** | Fixed (`9d7b419`) | Menu & API baca/tulis PPDB diblokir untuk role `TEACHER` (`403` + menu tersembunyi). |
| **F-19** | Fixed (`9d7b419`) | Menu `Input Nilai & Asesmen Guru` tampil untuk pemegang `exams.marks.read` sesuai scope guru. |
| **F-20** | Fixed (`9d7b419`) | `Total Siswa Aktif` di dasbor guru mengambil dari `/people/students` (`1`, sesuai direktori). |
| **F-21** | Fixed (`9d7b419`) | Penerimaan PPDB otomatis menautkan wali ke `parent_student_relationships` tanpa duplikasi akun. |

### Klarifikasi `MQ-09`
Berdasarkan dokumen *First Customer UAT* (`docs/ai-context/25-first-customer-uat-corrective-maintenance.md` & `Customer-Findings-Retest-Matrix.md`), **`MQ-09` adalah ID referensi bukti screenshot untuk `MQ-06`**, bukan skenario uji mandiri. Jejak baris `MQ-09` tetap dipertahankan pada matriks sebagai referensi bukti.

---

## 3. Daftar Targeted Retest & Skenario Terbuka untuk ChatGPT Work

Uji menggunakan data/akun simulasi `[UAT-SIM]` / `SIM-UAT2-...` pada tenant `ALFALAH` (`ALF-PST`, `2026/2027`) dengan autentikasi langsung oleh owner (tanpa menyalin password ke chat):

1. **Konfigurasi Jadwal `ALF-PST 2026/2027` (`C-01`, `F-03`, `E-02`):**
   - *(Atas persetujuan bersyarat owner)* Login `SCHOOL_ADMIN` → buka `Jadwal Siswa` / `Pengaturan Jadwal` → buat/aktifkan jadwal uji pada kelas/rombel simulasi (`[UAT-SIM]`) tanpa menimpa konfigurasi existing atau tenant lain → verifikasi jadwal tampil dan **Cetak Jadwal (PDF)**.
2. **Custom Role `Bendahara` (`C-07`, `D-02`):**
   - Login `SCHOOL_ADMIN` / `SCHOOL_DIRECTOR` → buka `Pengaturan Peran & Hak Akses` (`roles.manage`) → buat custom role **`Bendahara`** dengan prinsip *least privilege* (izin keuangan `fees.read`, `fees.heads.create`, `fees.structures.create`, `fees.demands.create`, `fees.payments.create`, `fees.reports.export` — **jangan** memberi `SCHOOL_ADMIN`), tetapkan ke akun staf simulasi, dan verifikasi akses keuangan serta penolakan modul non-keuangan.
3. **Agenda Ujian, Nilai Guru, Leger & Rapor (`MQ-13`, `C-03`, `F-14`, `F-19`, `E-02`):**
   - Login `SCHOOL_ADMIN` → buat agenda ujian `DRAFT` pada `2026/2027` (`F-14`) → tambahkan struktur/mapel & jadwal ujian → login `TEACHER` (`uat2.guru.literasi`) → pastikan menu `Input Nilai & Asesmen Guru` tampil di sidebar (`F-19`) → input nilai untuk siswa/kelas tugas → kembali ke `SCHOOL_ADMIN` untuk melihat Leger Nilai & **Cetak Rapor (PDF)**.
4. **Presensi & Dasbor Guru (`F-17`, `F-20`, `A-11`, `MQ-08`):**
   - Login `TEACHER` → buka `Presensi Harian Siswa` → pastikan Tahun Ajaran `2026/2027` & Cabang `ALF-PST` termuat dan presensi dapat disimpan untuk kelas tugas (`F-17`); cek `Allocation Matrix` vs `My Teaching Responsibilities`; cek `Total Siswa Aktif` di dasbor guru menampilkan `1` (`F-20`).
5. **Privasi PPDB Guru & Dokumen Privat PPDB (`F-18`, `F-08`, `C-06`, `E-01`):**
   - Login `TEACHER` → pastikan `PPDB & Calon Siswa` **tidak** tampil di sidebar/pencarian global (`F-18`).
   - Login `SCHOOL_ADMIN` → buka `PPDB & Calon Siswa` → klik tombol dokumen PDF pada `APP-2026-0001-27FD` → pastikan berkas terbuka/terunduh dan isi PDF valid (`F-08`).
6. **Relasi Wali PPDB & Portal Siswa/Wali (`F-21`, `F-16`, `C-07`, `D-02`):**
   - Terima 1 pengajuan PPDB baru `[UAT-SIM]` yang mencantumkan wali → cek Data Induk Siswa bahwa kolom `Orang Tua / Wali` terisi sesuai wali pengajuan (`F-21`).
   - Login akun `PARENT` yang sudah memiliki relasi anak terdaftar → pastikan dasbor wali bersih (`F-16`, tanpa tombol kuitansi yang ditolak `fees.read`) dan akses `Kotak Masuk` berfungsi. Login `STUDENT` → pastikan batas portal tetap terjaga.
7. **Cetak PDF Kuitansi (`C-02`, `E-02`):**
   - Buka arsip kuitansi `REC-2026-00001` → klik `Cetak` (`Print / Save as PDF`) di browser standar dan verifikasi hasil cetak bersih tanpa sidebar, memakai format `Rp ` dan tanggal Indonesia.
8. **Kualitas & Konsistensi (`F-04`–`F-07`, `F-09`, `F-11`–`F-13`, `F-15`, `MQ-12b`, `MQ-15`):**
   - Cek urutan rombel `A` sebelum `B` (`F-04`), label Indonesia (`F-05`), nilai `Jenis Kelamin` tersimpan di Dimensi Akademik pada siswa baru (`F-06`), keterangan `Tab Kerja Multitasking` (`F-07`), kategori `ATK` di Saldo Awal Stok `SIM-UAT2-SKU-1412` (`F-09`, `MQ-12b`), form awal aset (`F-11`) & dialog penugasan guru (`F-13`), konsistensi persentase presensi staf `4%` sebelum & sesudah refresh (`F-12`, `MQ-15`), serta panel profil pada viewport mobile `390 px` (`F-15`).
