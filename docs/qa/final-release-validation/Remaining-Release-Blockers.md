# Remaining Release Blockers

| ID | Status | Gate konkret |
|---|---|---|
| RL-01 keamanan | BLOCKED | Multi-role API/browser untuk platform owner, school/branch admin, Director, Teacher, Staff, Finance, Student, Parent; direct tab/API/ID/export/portal dan tenant/cabang/kelas positif-negatif. Audit 395 route masih static-only. |
| RL-02 storage | BLOCKED | Supabase Storage aktif/staging belum diuji; objek legacy tanpa metadata ditolak; kebijakan sharing, cabang dan backfill belum diputuskan. Portabilitas file ke VPS belum tersedia. |
| RL-03 persistence | BLOCKED | Operasi penuh 21 repository dan adapter provider belum diverifikasi per metode; transaksi lintas entitas, idempotency serta hasil commit tak pasti perlu tes. |
| RL-04 workflow | BLOCKED | PPDB→enrollment→akademik→presensi→fees→nilai/rapor dan inventory/assets/transport/komunikasi/portal belum E2E API→PG→browser→refresh→relogin→restart. |
| RL-05 56 halaman | BLOCKED | Seluruh item memiliki disposition NOT TESTED pada matriks teknis; browser non-Demo per halaman belum dijalankan. |
| RL-06 histori ALFALAH | BLOCKED | Identifier Phase 1 dan offering/assignment memerlukan backup, audit trail, UUID, tenant/cabang dan versi backend read-only; tidak membuktikan kehilangan data. |
| RL-07 migrasi | BLOCKED | Clean 001–057 lulus, tetapi upgrade dari snapshot production representatif, provider staging dan rollback rehearsal belum. |
| RL-08 VPS/DR | BLOCKED | Object storage portabel, HTTPS/Nginx/systemd Linux, backup eksternal/PITR, restore production-like dan load 10 tenant belum diuji. |
| RL-09 acceptance | BLOCKED | Independent customer acceptance setelah perbaikan belum dijalankan. |

Semua P1 keamanan dan integritas yang belum lulus gate di atas menahan release. **Tidak ada izin** push, merge, deployment, production migration, perubahan permission/data production, pembelian VPS, atau perubahan ALFALAH.

## Keputusan owner yang dikelompokkan

1. Hak berbagi dokumen per peran/objek/cabang, perlakuan objek lama dan metode backfill setelah inventaris read-only.
2. Invariant SKU mandiri versus wajib terkait produk; kontrak identifier siswa `universal_id`; kebijakan feature publik.
3. Formula/default produk dan koreksi nilai historis lokalisasi; tidak mengubah data lama tanpa keputusan.
4. RPO/RTO, retensi/backup eksternal, target concurrency/latensi 10 sekolah, model object storage VPS.
5. Tindakan pemulihan ALFALAH per UUID hanya setelah kronologi terbukti.
