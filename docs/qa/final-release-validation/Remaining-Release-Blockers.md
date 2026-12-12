# Remaining Release Blockers

| ID | Status | Gate konkret |
|---|---|---|
| RL-01 keamanan | BLOCKED untuk pelanggan | Bukti negatif/positif multi-role sudah ada pada jabatan, teacher academic scope, fees/adjustment, inventaris, transport, aset, komunikasi dan RBAC. Skenario operasional pelanggan pada direct tab/API/ID/export/portal lintas tenant/cabang/kelas serta write platform owner belum lengkap. Inventaris 395 route hanya pemetaan statis; pilih endpoint yang dipakai pelanggan untuk gate, bukan audit ulang semua route. |
| RL-02 storage | BLOCKED P1 | Render live `22ffb21` mempunyai `DATABASE_URL` tetapi tidak mempunyai key `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`; upload production gagal tertutup tanpa client Storage. Kombinasi PostgreSQL langsung + Supabase Storage sah menurut pemilihan client source, tetapi belum ada environment terisolasi provider untuk membuktikan. Bucket privat `school-documents` harus ada atau service role dapat membuatnya; service role perlu upload/remove/sign serta akses tabel metadata migration 051. Objek legacy tanpa metadata ditolak. Inventaris bucket/path/owner/cabang, kebijakan sharing dan backfill memerlukan owner. |
| RL-03 persistence | BLOCKED | Operasi penuh 21 repository dan adapter provider belum diverifikasi per metode; transaksi lintas entitas, idempotency serta hasil commit tak pasti perlu tes. |
| RL-04 workflow | PARTIAL | Jabatan/taxonomy, akademik, jadwal berversi, PPDB→siswa/enrollment, SPP→tagihan/pembayaran/kuitansi/piutang→adjustment/refund, presensi siswa/guru, perpustakaan issue→return→reserve/fulfill→fine paid→damaged, ujian→nilai→publikasi→rapor/statistik, serta komunikasi IN_APP draft→publish→inbox read/ack punya bukti browser/PG. Inventaris kategori→SKU→opening→in→out→adjustment→SO koperasi fulfilled lulus API/PG; tujuh form browser master/stok juga lulus, ledger setelah restart 8→10→9→8. Transportasi dan aset lifecycle terbukti API/PG serta readback browser; GPS live belum dikonfigurasi. Operasi variasi lain tetap PARTIAL dan harus dipilih menurut risiko pelanggan nyata. |
| RL-05 56 halaman | PARTIAL, disposition lengkap | Browser smoke non-Demo 56/56 terbuka; 56/56 baris punya fungsi parsial, filter atau prerequisite/otorisasi spesifik. Klasifikasi utama: 0 PASS lengkap, 54 PARTIAL, 0 FAIL, 2 BLOCKED, 0 halaman tanpa tes. Form browser 27–33 kini menyimpan data ke PG dan terbaca setelah restart. Update/delete/filter dan role negatif semua halaman belum lengkap; ini tidak otomatis P1 bila operasi tersebut bukan kebutuhan private alpha, tetapi perlu pemilihan skenario pelanggan sebelum release umum. |
| RL-06 histori ALFALAH | BLOCKED | Identifier Phase 1 dan offering/assignment memerlukan backup, audit trail, UUID, tenant/cabang dan versi backend read-only; tidak membuktikan kehilangan data. |
| RL-07 migrasi | BLOCKED | Clean 001–057 lulus, tetapi upgrade dari snapshot production representatif, provider staging dan rollback rehearsal belum. |
| RL-08 VPS/DR | BLOCKED untuk migrasi VPS nanti; bukan gate Render/Hostinger saat ini | Object storage portabel, HTTPS/Nginx/systemd Linux, backup eksternal/PITR, restore production-like dan load 10 tenant belum diuji. |
| RL-09 acceptance | BLOCKED | Independent customer acceptance setelah perbaikan belum dijalankan. |

P1 keamanan, integritas dan Storage operasional yang belum lulus menahan release pelanggan. RL-03 dan RL-05 mencatat batas cakupan; tidak mensyaratkan pengujian setiap metode/variasi sebelum private alpha tertutup. RL-08 adalah kesiapan migrasi masa depan dan bukan blocker otomatis infrastruktur existing. **Tidak ada izin** push, merge, deployment, production migration, perubahan permission/data production, pembelian VPS, atau perubahan ALFALAH.

## Keputusan owner yang dikelompokkan

1. Storage: akses provider staging terisolasi untuk uji bucket privat `school-documents`, service role, upload/sign/remove dan metadata; inventaris read-only bucket/path/objek legacy pada provider aktual; keputusan hak berbagi per peran/objek/cabang serta metode backfill owner metadata setelah inventaris. Perubahan key Render production memerlukan izin terpisah dan belum dilakukan.
2. Invariant SKU mandiri versus wajib terkait produk; kontrak identifier siswa `universal_id`; kebijakan feature publik.
3. Formula/default produk dan koreksi nilai historis lokalisasi; tidak mengubah data lama tanpa keputusan.
4. RPO/RTO, retensi/backup eksternal, target concurrency/latensi 10 sekolah, model object storage VPS.
5. Tindakan pemulihan ALFALAH per UUID hanya setelah kronologi terbukti.
