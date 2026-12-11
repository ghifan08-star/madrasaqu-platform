# Checkpoint 11 — isolasi tenant pada mapping taxonomy, 11 Desember 2026

Foreign key pada empat tabel assignment taxonomy memastikan ID target ada, tetapi tidak memastikan target berasal dari sekolah pengguna. Jalur PostgreSQL `syncUserTaxonomy` kini mengunci pengguna, memeriksa setiap kategori, subkategori, tag, dan label dalam sekolah pengguna dengan row lock, lalu mengganti mapping dalam transaksi yang sama. Readback empat mapping juga mengharuskan sekolah target sama dengan sekolah pengguna; mapping lintas tenant historis tidak lagi muncul melalui repository ini.

Tes PostgreSQL disposable menolak keempat jenis target dari sekolah lain, mempertahankan mapping lama setelah penolakan, lalu menyisipkan mapping lintas tenant secara langsung untuk memastikan keempat fungsi readback menyaringnya. Tes rollback kegagalan pada mapping berikutnya tetap lulus. Fixture tes dibersihkan. `npm run build:backend`, `npm run test:backend` (320/320), dan `git diff --check` lulus.

Batas: jalur taxonomy Supabase masih memakai memori pada banyak operasi dan belum layak dianggap persisted. Perbaikan ini melindungi adapter PostgreSQL langsung; adapter Supabase memerlukan implementasi provider/RPC serta tes terpisah. Tidak ada migration, data production, atau deployment yang diubah.
