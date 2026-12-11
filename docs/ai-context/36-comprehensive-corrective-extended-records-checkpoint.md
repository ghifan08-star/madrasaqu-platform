# Checkpoint 6 — child records siswa dan staf, 11 Desember 2026

`extended-records.repository` sebelumnya memiliki PostgreSQL dan memori, tetapi seluruh enam entitas (riwayat akademik, prestasi, kualifikasi, pengalaman, sertifikasi, dokumen) akan membaca/menyimpan di memori saat mode Supabase aktif. Jalur Supabase sekarang memakai provider dan gagal tertutup bila read/insert gagal. Mode memori tetap untuk Demo/testing.

Pada PostgreSQL, keenam operasi bulk insert kini memakai satu transaksi per batch. Tes disposable lokal membuktikan kualifikasi staf dan dokumen pengguna tersimpan/readback; dua dokumen bulk berhasil; foreign key invalid pada item kedua membatalkan seluruh batch. Fixture uji dihapus. `npm run build` dan `npm run test:backend` lulus (316/316); `git diff --check` lulus. Build awal menangkap constraint tipe pada helper transaksi, lalu diperbaiki sebelum verifikasi akhir.

**Batas:** Jalur Supabase belum diuji dengan adapter/provider. Bulk insert Supabase masih berupa beberapa request dan dapat parsial; perlu RPC/transaction server dan tes kegagalan sebelum dinyatakan tuntas. Tes PostgreSQL baru mencakup dua dari enam entitas secara langsung. Otorisasi caller dan isolasi tenant untuk setiap child record masih harus diuji. Ini bukan bukti seluruh workflow siswa/staf selesai.
