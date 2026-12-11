# Checkpoint 50 — Final Release Stabilization (11 Desember 2026)

Branch `fix/first-customer-uat-corrective`. Baseline sesi `df97544`; `7ad733a` adalah implementasi role atomik dan `ba6d186` checkpoint gate workspace. Baca `docs/qa/final-release-validation/Final-Release-Validation-Report.md` untuk disposition akhir. Semua perubahan owner/Antigravity yang ada dipertahankan.

## Perbaikan setelah checkpoint 49

- Akun sekolah berizin terbatas tidak lagi kehilangan sesi saat `/locations` menghasilkan 403. Daftar cabang kosong dan header cabang aktif tetap berasal dari `/auth/me`. Kegagalan 401, jaringan, dan server tetap melalui recovery sesi.
- Dasbor keuangan dapat memuat metrik dengan `fees.read` tanpa meminta `/academics/sessions` bila `academic_sessions.view` tidak ada. Tombol Input SPP disembunyikan tanpa `fees.payments.create`.
- Shortcut dasbor utama untuk presensi dan Buku Nilai memakai izin domain yang sesuai; AppShell tetap menjaga tab langsung.
- `HOST` backend dapat diatur melalui environment untuk loopback di belakang reverse proxy; default tetap kompatibel.

## Bukti lokal

- Browser non-Demo di backend lokal PostgreSQL disposable 057: akun fiktif `classes.view` saja melihat kelas dan inbox, tanpa menu keuangan/ujian/transport; percobaan Buku Nilai ditolak AppShell. Akun fiktif `fees.read` saja melihat finance, login dan refresh berhasil setelah fix, dasbor keuangan memuat metrik tanpa 403 serta menyembunyikan Input SPP. Tidak ada transaksi penting yang dilakukan. Dua user/role/credential dan 37 audit log yang dibuat pengujian dibersihkan dari database disposable dengan transaksi terarah.
- `npm run build` PASS; `npm run test:backend` PASS 322/322; tes frontend 7/7 PASS. Percobaan pertama suite backend tertolak sandbox pada socket `tsx` (`EPERM`), lalu lulus saat diulang dengan izin lokal.
- Bukti PG clean migration 001–057, backup/restore, Teacher HTTP, projection fees/exams, permission catalog dan load health ada pada laporan final dan checkpoint 49. Jangan tafsirkan health load sebagai kapasitas 10 sekolah.

## Gate

**NO-GO**. Matriks 14 audit, 36 pelanggan, 21 repository, 56 halaman memiliki disposition; banyak yang masih BLOCKED/NOT TESTED. Ini batas program, bukan klaim seluruh workflow telah diuji. Provider staging, snapshot representatif, portal multi-role, storage legacy, 56 halaman dan acceptance pelanggan belum lulus. Dilarang push, merge, deploy, migrasi/mutasi production serta perubahan data ALFALAH.
