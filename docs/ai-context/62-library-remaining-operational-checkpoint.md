# Checkpoint 62 — Reservasi, denda dan kerusakan perpustakaan

Lanjutan `57505dd`, fixture DPA/GWI pada PostgreSQL disposable `madrasaqu_corrective_057_clean`. Tidak ada production mutation/deployment; file owner/Antigravity tidak disentuh.

`packages/backend/tests/release-library-remaining-http.ts` memakai buku, copy dan anggota fiktif checkpoint sirkulasi sebelumnya. Reservasi berhasil, kemudian issue copy yang sama memenuhi reservasi. Pengembalian 12 Desember dengan due date 10 Desember menghasilkan fine ₹10; pembayaran CASH menjadikan PG `PAID`, saldo 0. Laporan damaged menandai copy DAMAGED tanpa fine tambahan. Browser Dasbor Perpustakaan menunjukkan 1 judul/1 copy, 0 available/1 DAMAGED, 2 sirkulasi, fine collected ₹10. Halaman Reservasi menunjukkan Fulfilled, Denda menunjukkan Settled, Buku Rusak menampilkan deskripsi/anggota, dan laporan Fine Ledger serta Lost & Damaged cocok. Setelah restart backend, API membaca reservasi/fine/damaged yang sama; tenant GWI tidak memperoleh reservasi DPA.

Baris 43 dan 47–50 worklist 56 halaman kini mempunyai bukti fungsi parsial. Sisa 11 halaman smoke-only. Queue multianggota, waiver/partial fine, lost/replacement, ekspor dan catatan kunjungan fisik belum diuji. Tidak ada perubahan kode aplikasi pada checkpoint ini.
