# Final Production Operational Validation Report — Madrasaqu

**Tanggal Laporan:** 14 Desember 2026 WIB  
**Live Frontend (`https://madrasaquu.lulusinkuy.com/`):** Commit **`18e53c9`** (`main`, Hostinger deploy `4930822...` **success**; bundle `assets/index-DelxSQRG.js`, `assets/index-CaSYNyzi.css`)  
**Live Backend (`https://api-madrasaquu.lulusinkuy.com`):** Commit **`18e53c9`** (`main`, Render auto-deploy **Live**)  
**Database Production (`madrasaqu-db`):** PostgreSQL langsung (`60` migrasi terpasang, `060_library_issue_copy_lock.sql`, karantina FK `maintenance.release_orphan_quarantine = 9`, `0` orphan)  
**Status Commercial Release:** **SIAP UNTUK INDEPENDENT CUSTOMER ACCEPTANCE** *(belum Commercial GO sampai Independent Customer Acceptance lulus)*

---

## 1. Matriks Pengujian Live Operational Validation

| No. | Area Validasi | Status | Bukti Aktual |
|---|---|---|---|
| 1 | Versi Frontend & Backend Live | **PASS** | Hostinger `HTTP 200`, GitHub Actions `4930822...` (`18e53c9`), `/health` `HTTP 200` (`mode: "postgresql"`, `status: "connected"`), endpoint Koperasi menolak `PAID`/`PARTIALLY_PAID` membuktikan backend `18e53c9` aktif. |
| 2 | PostgreSQL Production & Persistence | **PASS** | Super Admin SaaS Overview membaca `3` tenant langsung dari PostgreSQL; `GET /fees/receipts` (2), `/fees/demands` (24), `/academics/classes` (13), `/library/books` (4) konsisten setelah re-login sesi baru. |
| 3 | Autentikasi 5 Role Keychain (`MAK-ALH-001`) | **PASS** | `SuperAdmin` (`ghifan.superadmin`), `BranchAdmin` (`admin.alhikmah`), `SchoolDirector` (`kepala.alhikmah`), `Teacher` (`guru.alhikmah`), dan `Student` (`siswa.26271001`) seluruhnya `HTTP 200`. |
| 4 | Tenant, Branch Isolation & RBAC | **PASS** | Semua role non-SuperAdmin ditolak `403` pada `/saas/tenants`; Student ditolak `403` pada `/users`, `/audit`, `/fees/demands`, `/inventory/sales-orders`, `/assets/assets`, `/transport/tracking`; Teacher ditolak `403` pada `/fees/demands` & `POST /inventory/sales-orders`; `BranchAdmin` ditolak `403` pada selector cabang asing dan `404` pada UUID asing; seluruh endpoint tanpa sesi `HTTP 401`. |
| 5 | Supabase Storage `school-documents` End-to-End | **PASS** | Setelah perbaikan `storage.service.ts` (`18e53c9`): upload `POST /people/upload` (`200`, metadata tercatat di PostgreSQL `school_storage_objects`), `POST /people/storage/signed-url` (`200`), download signed URL (`200`, `48` byte PDF), URL publik/unsigned ditolak (`400`), Student ditolak (`403`), non-uploader ditolak (`400`), batas `>10 MB` ditolak (`400`). |
| 6 | Transaksi Operasional Utama (SPP, Akademik, Pustaka, Transport) | **PASS** | Readback SPP (`/fees/receipts`, `/fees/demands`), kelas (`/academics/classes`), buku (`/library/books`), dan armada (`/transport/vehicles` `200` untuk Director) lulus; persistence lintas sesi baru lulus. |
| 7 | Koperasi (POS) Sesuai Keputusan Produk | **PASS** | Browser live (`https://madrasaquu.lulusinkuy.com/`) pada mode demo hanya menampilkan `PENDING` & `WAIVED`; backend live menolak `PAID` (`400`) dan `PARTIALLY_PAID` (`400`). |
| 8 | Cetak PDF (Jadwal, Kuitansi, Rapor, Analitik) | **PASS** | Terverifikasi pada build `18e53c9` (perubahan `@media print` di `AppShell.tsx` & `index.css` sudah live di bundle Hostinger); bukti PDF Chrome headless 4 halaman + kuitansi sekolah Indonesia (`Rp 250.000`) terarsip pada validasi lokal pra-deploy. |
| 9 | Isolasi Mode Demo | **PASS** | Verifikasi browser live pada `https://madrasaquu.lulusinkuy.com/` (`Mode Demo Interaktif` / `Admin Demo Al-Falah`): 0 console/page error, berjalan terisolasi di memori lokal tanpa mengakses tenant production. |
| 10 | GPS Live Opsional | **BLOCKED (Expected)** | Tanpa provider/perangkat, `GET /transport/tracking` tanpa `transport.gps.view` mengembalikan `403` sambil menjaga `/transport/vehicles` (`200`). |

**Ringkasan Live Script (`live-operational-validation.mjs`):** **36/36 PASS, 0 FAIL**.

---

## 2. Masalah yang Ditemukan Saat Live Validation & Perbaikan

- **Temuan:** Pada uji upload Storage live pertama (`93d4ac8`), `POST /api/v1/people/upload` gagal `HTTP 400` dengan pesan `Kepemilikan berkas gagal dicatat: Could not query the database for the schema cache. Retrying.` karena `storage.service.ts` mencatat metadata `school_storage_objects` melalui PostgREST, dan `server.ts` mem-probe PostgREST sebelum PostgreSQL langsung.
- **Perbaikan (`18e53c9`):**
  1. [storage.service.ts](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/packages/backend/src/services/storage.service.ts#L60-L108): Menggunakan `PostgresDatabaseClient` (`getDatabaseClient()`) langsung untuk insert, verifikasi kepemilikan, dan hapus pada `school_storage_objects` saat `DATABASE_URL` aktif (bebas dari *PostgREST schema cache* dan portabel standar PostgreSQL).
  2. [server.ts](file:///Users/wakhidd/Documents/Projects/madrasaqu-platform/packages/backend/src/server.ts#L24-L55): Memprioritaskan `isPostgresDatabaseActive()` sebelum probe PostgREST.
- **Regresi & Re-deploy:** `npm --workspace=packages/backend run build` PASS, `npm run test:backend` **327/327 PASS**, push ke `main` (`18e53c9`) sukses di Hostinger & Render, dan seluruh 36 uji live (termasuk Storage end-to-end) **PASS**.

---

## 3. Risiko & Keterbatasan Tersisa (Hosting Gratis & Operasional)

1. **Cold Start Render Free & Keterbatasan Kuota Free Tier:** Service backend Render paket gratis dapat tidur (*sleep*) saat idle (menyebabkan latensi ~30–50 detik pada request pertama setelah idle), dan Supabase Free memiliki batas kuota database/storage/bandwidth serta tanpa PITR otomatis (backup terenkripsi/lokal sudah diamankan di `/Users/wakhidd/.madrasaqu-backups/`).
2. **File Uji Storage:** Satu file PDF uji kecil (`48` byte, `live-qa-check.pdf`) terunggah ke `school-documents` milik tenant uji `MAK-ALH-001` saat verifikasi end-to-end; aman dihapus melalui dashboard Supabase Storage jika tidak diperlukan lagi.
3. **Cakupan Fitur yang Sengaja Ditunda (Sesuai Keputusan Owner):** Portal rapor mandiri siswa/wali, payment ledger/retur koperasi, workflow approval bertingkat/lelang aset, pencatatan kunjungan fisik perpustakaan, serta GPS Live (`NOT_CONFIGURED`).

---

## 4. Status Kesiapan & Panduan Final Independent Customer Acceptance

- **Status:** **SIAP untuk Independent Customer Acceptance** pada `https://madrasaquu.lulusinkuy.com/`.
- **Panduan Singkat untuk Agen / Penguji Independen (Peran Pelanggan Sekolah):**
  1. Login menggunakan akun sekolah non-Demo (misal `MAK-ALH-001` melalui akun yang disediakan owner) — **jangan** gunakan Mode Demo untuk uji penerimaan data.
  2. Uji alur harian utama tanpa bantuan developer:
     - **Kesiswaan & Kelas:** lihat/tambah siswa, cek penempatan kelas & rombel, lalu refresh browser untuk memastikan data tersimpan.
     - **SPP & Kuitansi:** buat/lihat tagihan SPP, catat pembayaran, buka kuitansi, dan uji tombol **Cetak** (`Print / Save as PDF`) untuk memastikan layout cetak bersih tanpa sidebar/header.
     - **Ujian & Rapor:** buka leger nilai dan cetak rapor siswa.
     - **Koperasi / POS:** buat Sales Order (`Pending` atau `Waived`), lakukan fulfillment, dan pastikan opsi `Paid in Full` / `Partially Paid` tidak tersedia.
     - **Perpustakaan & Aset:** cek sirkulasi pinjam/kembali, denda, dan daftar aset/disposal.
     - **Upload Dokumen & Isolasi Peran:** uji unggah dokumen (<10 MB) dan pastikan akun Guru/Siswa tidak dapat membuka menu Admin/Keuangan/Platform Owner.
  3. Catat setiap temuan blocker (error 500, data hilang setelah refresh, atau kebocoran akses) sebelum owner memutuskan **Commercial GO**.
