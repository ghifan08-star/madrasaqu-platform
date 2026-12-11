# Checkpoint 5 — persistence PPDB, 11 Desember 2026

Jalur Supabase pada `admissions.repository` sebelumnya dapat mengembalikan fixture memori bila read kosong, query gagal, atau create/update gagal. Sumber PPDB, enquiry, follow-up dan aplikasi kini mengembalikan hasil cloud yang sebenarnya; error provider diteruskan dan tidak menghasilkan penyimpanan memori palsu. Nomor tampilan enquiry/aplikasi pada jalur cloud sekarang menghitung data tenant di provider, bukan tabel memori. Sufiks acak tetap dipakai; perhitungan count bukan sequence transaksional dan masih perlu uji concurrency/kontrak nomor lebih lanjut.

Tes PostgreSQL disposable memverifikasi create/read sumber, create/read/update enquiry, follow-up, pembacaan langsung SQL, dan penolakan ID enquiry pada tenant lain. Fixture dibersihkan. Aplikasi PPDB dan konversi belum diretest karena database disposable ini tidak memiliki sesi akademik/kelas; ini adalah prerequisite spesifik, bukan klaim lulus. Jalur Supabase perlu adapter mock/provider test untuk memastikan error dan hasil kosong. Tidak ada perubahan production.

`npm run build` lulus; warning PostCSS dan ukuran bundle tetap ada. `npm run test:backend` lulus 316/316. `git diff --check` lulus.
