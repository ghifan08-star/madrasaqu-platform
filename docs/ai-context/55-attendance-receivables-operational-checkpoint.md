# Checkpoint 55 — Presensi, piutang, dan dasbor PostgreSQL

Lanjutan checkpoint 54 pada branch `fix/first-customer-uat-corrective`. Hanya PostgreSQL lokal disposable `madrasaqu_corrective_057_clean`, backend 127.0.0.1:4000, dan Vite 127.0.0.1:5179. Tidak ada push, merge, deployment, atau mutasi production. Perubahan owner/Antigravity tidak disentuh.

## Bukti fungsi baru

- Setelah backend dimulai ulang, akun admin fiktif DPA login lagi. Dua kuitansi dari sesi sebelumnya tetap terbaca. Ini membuktikan readback sesudah restart/relogin untuk jalur SPP lokal.
- Browser menandai siswa `ADM-2026-9068` PRESENT pada 12 Desember 2026, menyimpan, refresh, lalu memuat kembali status PRESENT. Guru fixture `releaseqa_teacher_472d9fc6` ditandai PRESENT dengan check-in 08:00 dan check-out 14:00; setelah refresh nilai dan status tetap ada. SQL read-only menunjukkan `user_attendance` masing-masing satu STUDENT dan STAFF PRESENT pada tanggal itu.
- Dasbor awal menampilkan dua pembayaran sebagai `Siswa —` dan format default Rp, sementara daftar kuitansi memiliki identitas lengkap dan tenant fixture DPA menyimpan INR. Dasbor kini mengambil daftar kuitansi terhidrasi untuk transaksi terbaru dan memakai `useCurrency()` sesuai konfigurasi sekolah. Retest browser menunjukkan kedua baris `CalonQA Release`, `ADM-2026-9068`, kelas/rombel, CASH, ₹ 1,00,000.00, LUNAS. Tidak mengubah setting tenant.
- Browser menerbitkan tagihan belum dibayar `DEM-2026-00003` untuk Januari 2027. Halaman Tunggakan & Buku Piutang menampilkan 3 tagihan total 300000, 2 pembayaran 200000, outstanding 100000. Ledger menampilkan debit/kredit dan saldo akhir 100000; filter overdue kosong karena due date belum lewat. Refresh browser tetap menampilkan nilai yang sama. SQL PG membenarkan count 3, net 300000, paid 200000.

## Gate yang dijalankan

`npm run build` PASS frontend/backend. `npm run test:backend` PASS 322/322 setelah dijalankan dengan izin lokal untuk IPC `tsx`; upaya pertama di sandbox biasa gagal `EPERM` sebelum tes berjalan, bukan kegagalan aplikasi. `release-operational-http.ts` PASS setelah restart: health PostgreSQL connected, sembilan login role fixture, taxonomy PG/API, tenant asing tidak melihat data, direct user ID/branch header ditolak, sebelas domain GET 200. Browser dan SQL PG adalah bukti terpisah.

Status penuh 21 repository dan 56 halaman tetap mengikuti matriks: attendance dan fees masih parsial; halaman 1–9 memiliki bukti fungsi tertentu, 47 halaman worklist lain belum functional retest. Lanjutkan dari baris 10 sesuai risiko; jangan menilai smoke 56/56 sebagai PASS fungsi. Provider Supabase Storage staging dan arsip dokumen lama masih membutuhkan akses/inventaris owner sebagaimana laporan sebelumnya.
