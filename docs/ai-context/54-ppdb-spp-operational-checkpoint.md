# Checkpoint 54 — PPDB dan SPP pada PostgreSQL lokal

Baseline `597c118`, branch `fix/first-customer-uat-corrective`. Hanya data fiktif pada `madrasaqu_corrective_057_clean` (port 55439); tidak ada mutasi production, push, merge, atau deployment. Perubahan owner/Antigravity tetap tidak disentuh.

## PPDB

Browser admin sekolah DPA membuat enquiry `CalonQA Release`, menerbitkan application `APP-2026-0001-8D43`, lalu mengonversinya menjadi siswa `ADM-2026-9068` pada kelas/rombel fixture tanpa membuat akses login. Setelah refresh, application tetap `ADMITTED`; Data Induk Siswa menampilkan profil dan enrollment. SQL read-only mengonfirmasi masing-masing satu `student_profiles`, `student_academic_enrollments`, dan application ADMITTED yang terhubung. Kontak orang tua pada PPDB tidak otomatis menjadi akun/relasi wali di Data Induk (`Belum Ada`); jalur onboarding wali harus diuji terpisah. Jangan menganggapnya data hilang.

## SPP

Browser membuat pos biaya `REL-SPP-1211` dan struktur bulanan 100000 untuk kelas fixture. Generate tagihan Desember 2026 menghasilkan `DEM-2026-00001`; percobaan ulang periode yang sama menghasilkan 0 baru/1 duplikat dilewati. Kasir memilih siswa hasil PPDB, membayar kas fiktif, dan membuat `REC-2026-00001`. Arsip kuitansi menampilkan siswa/NIS/kelas; refresh dasbor menampilkan pembayaran. SQL read-only mengonfirmasi satu pos, satu struktur, satu demand, satu payment, satu receipt saat pemeriksaan pertama.

Pratinjau kuitansi segera setelah POST semula menampilkan nama/NIS kosong dan `Class (A)` meskipun detail arsip benar. `FeeCollectionModule` kini melakukan GET receipt by ID setelah POST dan memakai data siswa terpilih sebagai fallback presentasi. Build frontend/backend lulus. Retest browser membuat tagihan November 2026 `DEM-2026-00002`, membayar fiktif, dan pratinjau `REC-2026-00002` menampilkan `CalonQA Release`, `ADM-2026-9068`, kelas dan rombel benar, metode CASH. Ini dua transaksi fixture, bukan pengulangan transaksi yang hasilnya tidak diketahui.

Tenant fixture DPA menyimpan `currency=INR`, `currency_symbol=₹`, `locale=en-IN` pada PostgreSQL. Tampilan ₹ di modul biaya mengikuti konfigurasi sekolah. Dasbor menampilkan Rp pada pembayaran ini; inkonsistensi lintas modul perlu uji lokalisasi sekolah IDR terpisah, tanpa memaksa perubahan currency tenant.

## Lingkungan setelah usage limit

Sesi backend dan Vite berhenti saat chat terputus. PostgreSQL masih hidup sebagai PID lokal; koneksi sandbox biasa ditolak, tetapi `pg_isready` dan query read-only melalui izin lokal berhasil. Fixture manifest dan password lokal mode 0600 tetap di `/private/tmp`. Hidupkan backend/Vite lagi sebelum uji browser berikutnya. Data fiktif dua kuitansi masih ada. Lanjutkan matriks 56 halaman dari baris 9 dan workflow nonkeuangan; jangan ulang hasil PASS di atas kecuali regresi.
