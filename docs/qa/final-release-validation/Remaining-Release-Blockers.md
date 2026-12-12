# Remaining Release Blockers

| ID | Status | Gate konkret |
|---|---|---|
| RL-01 keamanan | BLOCKED | Multi-role API/browser untuk platform owner, school/branch admin, Director, Teacher, Staff, Finance, Student, Parent; direct tab/API/ID/export/portal dan tenant/cabang/kelas positif-negatif. Audit 395 route masih static-only. |
| RL-02 storage | BLOCKED P1 | Render live `22ffb21` mempunyai `DATABASE_URL` tetapi tidak mempunyai key `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`; upload production gagal tertutup tanpa client Storage. Kombinasi PostgreSQL langsung + Supabase Storage sah menurut pemilihan client source, tetapi belum ada environment terisolasi provider untuk membuktikan. Bucket privat `school-documents` harus ada atau service role dapat membuatnya; service role perlu upload/remove/sign serta akses tabel metadata migration 051. Objek legacy tanpa metadata ditolak. Inventaris bucket/path/owner/cabang, kebijakan sharing dan backfill memerlukan owner. |
| RL-03 persistence | BLOCKED | Operasi penuh 21 repository dan adapter provider belum diverifikasi per metode; transaksi lintas entitas, idempotency serta hasil commit tak pasti perlu tes. |
| RL-04 workflow | BLOCKED | Jabatan/taxonomy, akademik, jadwal berversi, PPDB→siswa/enrollment, SPP→tagihan/pembayaran/kuitansi/piutang, adjustment/refund, presensi siswa/guru, perpustakaan issue→return→reserve/fulfill→fine paid→damaged, ujian→nilai→publikasi→rapor/statistik, serta komunikasi IN_APP draft→publish→inbox read/ack punya bukti browser/PG parsial. Inventaris kategori→SKU→opening→in→out→adjustment→SO koperasi fulfilled lulus via API/PG; browser ledger, SO dan filter cocok. Transportasi kendaraan→pengemudi→rute/halte→alokasi siswa→trip selesai dan Aset kategori→serah/kembali→mutasi→servis→disposal terbukti API/PG serta readback browser; GPS live belum dikonfigurasi. Bug projection kuitansi, dropdown kelas leger, agregasi komunikasi, readback adjustment dan statistik ujian diperbaiki/retest. Tes atomik PG PPDB, aset, fees/refund, stok, impor siswa dan RBAC lulus; operasi lengkap tiap domain belum E2E browser. |
| RL-05 56 halaman | BLOCKED untuk operasi lengkap | Browser smoke non-Demo 56/56 terbuka; 56/56 baris kini punya fungsi parsial, filter atau prerequisite/otorisasi spesifik. Halaman 27–33 hanya API/PG untuk transaksi, belum browser formulir. Update/delete/filter dan role negatif tiap halaman belum lengkap; fungsi parsial tidak berarti PASS penuh. |
| RL-06 histori ALFALAH | BLOCKED | Identifier Phase 1 dan offering/assignment memerlukan backup, audit trail, UUID, tenant/cabang dan versi backend read-only; tidak membuktikan kehilangan data. |
| RL-07 migrasi | BLOCKED | Clean 001–057 lulus, tetapi upgrade dari snapshot production representatif, provider staging dan rollback rehearsal belum. |
| RL-08 VPS/DR | BLOCKED | Object storage portabel, HTTPS/Nginx/systemd Linux, backup eksternal/PITR, restore production-like dan load 10 tenant belum diuji. |
| RL-09 acceptance | BLOCKED | Independent customer acceptance setelah perbaikan belum dijalankan. |

Semua P1 keamanan dan integritas yang belum lulus gate di atas menahan release. **Tidak ada izin** push, merge, deployment, production migration, perubahan permission/data production, pembelian VPS, atau perubahan ALFALAH.

## Keputusan owner yang dikelompokkan

1. Storage: akses provider staging terisolasi untuk uji bucket privat `school-documents`, service role, upload/sign/remove dan metadata; inventaris read-only bucket/path/objek legacy pada provider aktual; keputusan hak berbagi per peran/objek/cabang serta metode backfill owner metadata setelah inventaris. Perubahan key Render production memerlukan izin terpisah dan belum dilakukan.
2. Invariant SKU mandiri versus wajib terkait produk; kontrak identifier siswa `universal_id`; kebijakan feature publik.
3. Formula/default produk dan koreksi nilai historis lokalisasi; tidak mengubah data lama tanpa keputusan.
4. RPO/RTO, retensi/backup eksternal, target concurrency/latensi 10 sekolah, model object storage VPS.
5. Tindakan pemulihan ALFALAH per UUID hanya setelah kronologi terbukti.
