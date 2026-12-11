# Checkpoint 53 — Jadwal akademik PostgreSQL

Baseline `a07fc3f`, branch `fix/first-customer-uat-corrective`. Tidak ada mutasi production, push, merge atau deployment. Perubahan owner/Antigravity tetap tidak disentuh.

Browser admin fiktif DPA membuat kelompok mata pelajaran (`REL-GRP-1211`) berisi satu mapel, menyimpan konfigurasi jam V1, menugaskan guru sah ke kelas/rombel/mapel, lalu mencoba mengisi slot jadwal siswa. Percobaan awal gagal: master hasil hidrasi membawa `session_name` yang bukan kolom `timetable_master`; operasi yang gagal sudah mengarsipkan versi aktif V1. Ini bug integritas production-path yang nyata, bukan prerequisite.

Repository jadwal kini memisahkan kolom database dari field hidrasi dan menyimpan archive master lama, master baru, serta semua detail dalam satu transaksi PostgreSQL. Advisory lock dan pemeriksaan nomor versi mencegah dua penulis menerbitkan versi yang sama. Aktivasi versi juga memakai transaksi. Service mengambil kode sekolah/cabang/sesi dari repository sesuai PostgreSQL, bukan memory seed. Mode Demo dan adapter existing tetap memakai jalur sebelumnya; identitas fiktif V1/V2 yang sempat dibuat dengan kode memory tidak diubah. V1 fixture yang terarsip karena bug dipulihkan hanya pada database disposable dengan UUID tepat.

Tes PG khusus `release-timetable-postgres.integration.ts` PASS: FK gagal memicu rollback dan mempertahankan versi aktif; snapshot readback, konkurensi satu pemenang, aktivasi versi, dan penolakan tenant asing. Retest browser setelah restart backend membuat V2 lalu V3; V3 berkode `TT-DPA-DELMAIN-RELF7F4272-V003`, menunjukkan kode PostgreSQL yang sah. Refresh browser menunjukkan dua slot. PG menampilkan V1/V2 archived, V3 active, jumlah detail 0/1/2; kelompok mapel satu item dan satu penugasan guru juga ada di PG. `npm run build` dan regresi backend 322/322 PASS.

Worklist halaman 4–6 kini memiliki bukti fungsi parsial. Hapus slot, riwayat/aktivasi via browser, cetak/export, serta 50 halaman lain tetap dalam matriks. Jangan menilai browser smoke 56/56 sebagai kelulusan workflow.
