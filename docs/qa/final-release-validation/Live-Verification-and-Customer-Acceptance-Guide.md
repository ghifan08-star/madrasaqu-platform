# Live Verification & Independent Customer Acceptance Guide — Madrasaqu

**Tanggal Release:** 14 Desember 2026 WIB  
**Commit Produksi Live:** `93d4ac8` (`main` & `fix/first-customer-uat-corrective`)  
**Status Commercial Release:** **MENUNGGU LIVE AUTHENTICATED SMOKE & INDEPENDENT CUSTOMER ACCEPTANCE** *(jangan nyatakan Commercial GO sebelum kedua tahap di bawah lulus)*

---

## 1. Ringkasan Eksekusi Kelompok 1–4 (Terverifikasi)

1. **Backup Persisten & Pemulihan:**
   - Pre-mutation (`047`): `/Users/wakhidd/.madrasaqu-backups/madrasaqu-production-readonly-20261214.dump` (`817.298` byte, `0600`, SHA-256 `4a971aa7ef85c2576f313d12a8f4fc0739a96757f623dc31bb0ded763b6699c5`, `pg_restore --file=/dev/null` PASS).
   - Post-migration (`060`): `/Users/wakhidd/.madrasaqu-backups/madrasaqu-production-post-060-20261214.dump` (`844.265` byte, `0600`, `pg_restore --file=/dev/null` PASS).
2. **Kelompok 1 — Koreksi FK Production (`8+1`):** `COMMITTED` dengan `LOCK TABLE ... IN SHARE ROW EXCLUSIVE MODE`, validasi eksak 9 UUID (`school_code = MAK`, `8 AVAILABLE`, `1 ACTIVE`, `0` referensi hilir), karantina RLS `maintenance.release_orphan_quarantine = 9` baris, `remaining_orphan_copies = 0`, `remaining_orphan_stops = 0`.
3. **Kelompok 2 — Migration Production (`048–060`):** `13 new migrations applied, 47 up to date` menggunakan TLS `sslmode=verify-full` + CA resmi Supabase (`prod-ca-2021.crt`). Total ledger `60` (`060_library_issue_copy_lock.sql`), `school_storage_objects` terbentuk.
4. **Kelompok 3 — Supabase Storage & Render:** Bucket privat `school-documents` (10 MB, tanpa public policy) aktif di `madrasaqu-db`; `DATABASE_URL`, `SUPABASE_URL`, dan `SUPABASE_SERVICE_ROLE_KEY` aktif di Render (`madrasaqu-platform` Live).
5. **Kelompok 4 — Deployment & Verifikasi Live Awal:**
   - GitHub Actions `Deploy Frontend to Hostinger` (`49303361149`) **success** (`1m1s`).
   - `https://madrasaquu.lulusinkuy.com/` (`HTTP 200`, `assets/index-DelxSQRG.js`, `assets/index-CaSYNyzi.css`, 0 console/page error, Mode Demo & dropdown POS `PENDING`/`WAIVED` terverifikasi di browser).
   - `https://api-madrasaquu.lulusinkuy.com/health` (`HTTP 200`, `mode: "postgresql"`, `status: "connected"`).
   - Endpoint sensitif tanpa sesi (`/api/v1/users`, `/api/v1/audit`, `/api/v1/saas/tenants`, `/api/v1/transport/tracking`) mengembalikan **`HTTP 401`**.

---

## 2. Daftar Periksa Verifikasi Live Terautentikasi (Owner / QA Keychain)

Gunakan akun QA fiktif pada macOS **Keychain Access** (`MAK-ALH-001` dan Super Admin) di `https://madrasaquu.lulusinkuy.com/`:

| No. | Skenario Uji Live | Akun Uji | Kriteria Lulus |
|---|---|---|---|
| 1 | **Super Admin Platform** | `Madrasaqu-Production-SuperAdmin` (`ghifan.superadmin`) | Login berhasil; **Tata Kelola Platform** menampilkan `3 lembaga`, `4 kampus`, `168 siswa`, `230 pengguna`; tidak ada kebocoran ke tenant tanpa izin. |
| 2 | **Admin Cabang & Isolasi Scope** | `Madrasaqu-Production-BranchAdmin` (`admin.alhikmah`, `MAK-ALH-001`) | Login berhasil; data siswa, keuangan, inventaris, aset, perpustakaan, dan audit log terbatas pada cabang yang diizinkan. |
| 3 | **Kepala Sekolah & Guru** | `Madrasaqu-Production-SchoolDirector` & `Madrasaqu-Production-Teacher` | Hanya menu & data sesuai permission/kelas yang diizinkan; akses admin/SaaS ditolak (`403` / tersembunyi). |
| 4 | **Siswa (Portal Existing)** | `Madrasaqu-Production-Student` (`siswa.26271001`) | Hanya melihat kotak masuk & fitur portal existing; dilarang mengakses modul admin/keuangan/audit (`403`). |
| 5 | **Supabase Storage Privat End-to-End** | `admin.alhikmah` | Upload dokumen uji (<10 MB) → simpan → refresh/unduh via signed URL berhasil → akses URL tanpa token ditolak → hapus dokumen uji setelah verifikasi. |
| 6 | **Koperasi / POS Guard** | `admin.alhikmah` | Buat Sales Order `PENDING` → fulfill → cek stok berkurang → batalkan pesanan uji; pastikan status `PAID`/`PARTIALLY_PAID` tidak tersedia di form dan ditolak API (`400`). |
| 7 | **Cetak PDF / Print View** | `admin.alhikmah` | Uji `Print / Save as PDF` pada Jadwal, Kuitansi, dan Rapor: header/sidebar/navigasi tersembunyi dan format Rupiah (`Rp `) serta tanggal `DD/MM/YYYY` benar. |

---

## 3. Panduan Independent Customer Acceptance (Sebelum Commercial GO)

Sebelum mengumumkan **Commercial Launch**, lakukan uji penerimaan independen bersama perwakilan pengguna sekolah (non-developer):

1. **Lingkup yang Dijanjikan pada Rilis Pertama:**
   - Manajemen operasional sekolah (Profil Lembaga & Cabang, Kesiswaan & Staf, Kelas/Rombel/Jadwal, Absensi, SPP & Keuangan/Kuitansi/Piutang, Ujian/Leger/Rapor & Analitik, Komunikasi `IN_APP`, Transportasi inti, Inventaris & Sales Order `PENDING`/`WAIVED`, Aset & Disposal existing, Perpustakaan sirkulasi/denda/laporan, RBAC & Audit Log).
   - **Tidak dijanjikan pada rilis ini (sesuai keputusan produk):** akses rapor mandiri di portal siswa/wali, payment ledger & retur koperasi, workflow approval bertingkat/lelang aset, pencatatan kunjungan fisik perpustakaan, serta GPS Live (opsional `NOT_CONFIGURED`).
2. **Kriteria Lulus Customer Acceptance:**
   - Perwakilan sekolah berhasil menjalankan alur harian inti tanpa bantuan developer: input/edit siswa, absensi, tagihan & kuitansi SPP, input nilai & cetak rapor, peminjaman/pengembalian buku, serta pengecekan peran staf/guru.
   - Tidak ada data antar-sekolah atau antar-cabang yang bocor.
   - Tidak ada error fatal (500) atau kehilangan data setelah refresh/login ulang.
3. **Keputusan Commercial GO:**
   - Setelah seluruh 7 poin Verifikasi Live Terautentikasi dan Customer Acceptance dinyatakan **LULUS** oleh owner dan penguji independen, barulah status rilis dapat dinaikkan menjadi **Commercial GO**.
