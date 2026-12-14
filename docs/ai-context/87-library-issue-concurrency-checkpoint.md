# Checkpoint konkurensi sirkulasi — 14 Desember 2026

Melanjutkan `87b966f` pada PostgreSQL disposable lokal. Tes dua request POST peminjaman serentak untuk **satu eksemplar fiktif** awalnya menghasilkan HTTP 201/201 dan dua baris `ISSUED` di PostgreSQL. Ini kegagalan integritas operasional, bukan hasil audit statis.

Migration additive 060 memasang trigger PostgreSQL pada insert `library_issues`: baris eksemplar dikunci, sekolah/judul/status AVAILABLE dan ketiadaan pinjaman aktif diperiksa, lalu status eksemplar menjadi ISSUED dalam transaksi insert yang sama. Data historis tidak diubah dan tidak ada unique index yang dapat gagal karena duplikat historis. Retest dua request menghasilkan 201/400 dengan tepat satu pinjaman aktif. Fixture dikembalikan dan ditandai selesai. Regresi renew→return dan cancel reservation API/PG lulus. Build backend lulus.

Migration 060 diterapkan **hanya** pada database disposable sebagai upgrade dari 001–059 (1 baru, 59 up to date). Clean migration 001–060 dan full regression masih gate akhir. Halaman 46 tetap PARTIAL untuk variasi reservasi/denda serta scope cabang. Matriks 40 PASS, 15 PARTIAL, 0 FAIL, 1 BLOCKED; 28 operasi/skenario bernama tersisa. Tidak ada mutasi production atau file owner/Antigravity yang di-stage.
