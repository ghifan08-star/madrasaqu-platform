# Checkpoint scope anggota dan reservasi perpustakaan — 14 Desember 2026

Melanjutkan `67b98b6`. Semua pengujian memakai backend lokal, akun fiktif dan PostgreSQL disposable `127.0.0.1:55439`; production tidak diubah. Perubahan owner/Antigravity tetap tidak di-stage.

- Tes awal `release-library-member-reservation-scope-http.ts` membuktikan admin cabang Dwarka dapat membaca daftar/detail, mengubah anggota Noida, melihat reservasinya dan membatalkannya. Status HTTP awal: list 200 berisi anggota asing, direct member 200, update 200, list reservasi 200 berisi reservasi asing, cancel 200.
- Guard route sekarang memeriksa relasi anggota terhadap cabang melalui `user_location_access` atau enrollment siswa aktif di PostgreSQL. List anggota dan reservasi difilter, direct member/user/update/create serta create/cancel reservasi cabang asing ditolak 403. Cabang sendiri tetap dapat membaca/mengubah anggota dan membuat/membatalkan reservasi. Tes fiktif dibersihkan dan status anggota asli dipulihkan.
- Uji regresi copy/loan/fine cabang tetap lulus. Katalog judul bersama tetap dapat dibaca, tetapi array eksemplar dan hitungan eksemplar pada list/direct buku kini memakai cabang yang sah. Copy Noida fiktif tidak mengubah hitungan laporan buku dan dasbor Dwarka.
- `npm run build:backend`, `release-library-member-reservation-scope-http.ts`, `release-library-branch-scope-http.ts` lulus. Matriks 56 halaman kini **44 PASS, 11 PARTIAL, 0 FAIL, 1 BLOCKED GPS**, dengan **20 operasi/skenario bernama** terbuka. Halaman 47 PASS; halaman 50 PARTIAL karena pencatatan kunjungan fisik belum tersedia pada kontrak UI/API, bukan karena ekspor atau scope laporan cabang.

Full regression dan clean migration 001–060 masih gate akhir. Tidak ada push, merge, deployment atau mutasi production.
