# Checkpoint 7 — transaksi taxonomy, 11 Desember 2026

`syncUserTaxonomy` sebelumnya menghapus mapping kategori/subkategori/tag/label dan menambahkan pengganti memakai query PostgreSQL terpisah. Jika mapping berikutnya gagal, mapping lama sudah hilang. Jalur PostgreSQL kini memakai satu transaksi dengan rollback.

Tes pada PostgreSQL disposable membuat user serta dua kategori fiktif, memasang kategori A, lalu memaksa foreign key gagal saat permintaan mengganti ke kategori B dan tag tidak ada. Setelah penolakan, kategori A tetap terpasang dan B tidak muncul. Fixture dihapus.

`npm run build` dan `npm run test:backend` lulus (316/316). `git diff --check` lulus.

**Batas:** Seluruh jalur taxonomy Supabase masih memory-only; operasi CRUD dan sync perlu adapter/RPC transaksional sebelum dinyatakan aman pada mode itu. Tes ini hanya membuktikan rollback PostgreSQL untuk satu kombinasi mapping. Tidak ada perubahan production.
