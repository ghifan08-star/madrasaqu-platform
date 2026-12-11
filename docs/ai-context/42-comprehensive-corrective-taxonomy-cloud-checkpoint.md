# Checkpoint 12 — persistence taxonomy adapter Supabase, 11 Desember 2026

Repository taxonomy sebelumnya memakai memory engine untuk seluruh operasi saat Supabase aktif. Designation, kategori, subkategori, tag, label, dan readback mapping kini memakai PostgREST provider secara fail-closed. `syncUserTaxonomy` memakai RPC additive `053_user_taxonomy_sync_atomic.sql`, yang mengunci pengguna dan target, memastikan semua target berasal dari sekolah pengguna, mengganti mapping, serta menulis audit dalam satu transaksi. Jalur PostgreSQL langsung juga memasukkan audit sync ke transaksi yang sama. Service menolak update/hapus subkategori, tag, dan label milik sekolah lain serta menolak parent kategori lintas tenant.

Bukti lokal:

- Clean migration 001–053 lulus pada `madrasaqu_corrective_053_final`; upgrade 053 dari 52 migrasi lulus pada `madrasaqu_corrective_052_clean`. Kedua database disposable lokal.
- Tes RPC pada PostgreSQL disposable memverifikasi insert, pengosongan mapping, penolakan target asing, rollback ketika tahap mapping berikutnya gagal, audit readback, dan rollback mapping saat insert audit dipaksa gagal. ACL fungsi mencabut `PUBLIC`; `service_role` diberi `EXECUTE` hanya jika role tersedia.
- Tes repository PostgreSQL menolak empat jenis target lintas tenant, menyaring empat jenis mapping lintas tenant pada readback, menolak operasi service pada subkategori/tag/label tenant lain, dan memverifikasi audit sync serta rollback saat actor tidak sah. Fixture dibersihkan.
- `npm run build` lulus; `npm run build:backend` lulus setelah perubahan akhir; `npm run test:backend` lulus 320/320; `git diff --check` lulus.

Batas: adapter PostgREST belum diuji terhadap layanan Supabase aktif. Audit pada CRUD master taxonomy masih dipanggil terpisah dari penyimpanan master, sehingga kegagalan audit dapat meninggalkan perubahan master walau request gagal. Query dan katalog besar membutuhkan tes pagination lebih lanjut. Migration 053 belum dijalankan di production dan harus dipasang sebelum jalur RPC dipakai saat release. Tidak ada perubahan production atau deployment.
