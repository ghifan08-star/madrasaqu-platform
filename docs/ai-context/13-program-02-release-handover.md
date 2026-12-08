# Program 02 — Release Handover Antigravity

Tanggal checkpoint: 8 Desember 2026. Branch: `codex/security-backend-improvement`. Checkpoint source lokal: `c604623` (`security: checkpoint Program 02 backend hardening`), di atas `88b4967`. Belum ada push, merge, deployment, atau perubahan production.

## Cakupan dan perubahan Codex

Menutup temuan Astra Batch 2A/2B dengan perubahan minimum: dynamic RBAC dan role kustom tetap didukung; guard izin diterapkan pada route sensitif; scope sekolah/cabang/kelas/mapel mengikuti assignment; akses direktur dibatasi delegasi eksplisit di lembaganya; siswa yang diterima dapat login sebelum penempatan rombel dengan akses akademik terbatas; PPDB tetap memakai aktivasi yang tersedia tanpa fallback password; operasi Fees memakai idempotency key per tindakan; mutasi inventory dan aset memakai RPC transaksional. Permission sensitif tidak diberikan otomatis.

75 deklarasi method/path route yang dibandingkan tidak berubah dan tidak ada route ditambah/dihapus. Perilaku akses diperketat dengan guard. Migration menambah RPC/tabel operasi internal; kontrak API eksternal yang sah dipertahankan.

### Migration baru

| Migration | Fungsi |
|---|---|
| 025 `fees_permissions` | Catalog izin Fees. |
| 026 `domain_permissions` | Catalog izin per domain. |
| 027 `fees_atomic_operations` | Operasi pembayaran/refund atomik dan ledger idempotensi. |
| 028 `fees_demand_operations` | Operasi tagihan/penyesuaian atomik. |
| 029 `inventory_direct_stock_atomic` | Mutasi stok langsung atomik. |
| 030 `inventory_opening_stock_atomic` | Stok awal atomik. |
| 031 `inventory_order_movements_atomic` | Pergerakan stok PO/SO atomik. |
| 032 `asset_lifecycle_atomic` | Siklus hidup aset atomik. |
| 033 `admissions_convert_atomic` | Konversi PPDB atomik. |
| 034 `operation_acl_hardening` | RLS dan revoke akses anon/authenticated pada tabel operasi/RPC sensitif. |

Migrasi historis 001–024 tidak diubah.

## Bukti pengujian

- Baseline sebelum Program 02: 285 backend tests, 9 PostgreSQL integration tests, build frontend/backend lulus; migration 025–033 menjadi acuan awal. Setelah rekonsiliasi dua tes historis dan Batch 2B, bukti yang tersedia adalah 288 backend tests, 9 PostgreSQL integration tests, build frontend/backend lulus. Astra review dan perbaikan Batch 2B menjadi checkpoint sebelumnya. Suite penuh tidak diulang pada finalisasi ini karena source tidak berubah setelah bukti tersebut.
- Koneksi `madrasaqu-db` diverifikasi baca-saja: project ref `qoriqqehclkbxljtmhvk`, database `postgres`, PostgreSQL 17.12, ledger `_schema_migrations`. Render memakai session pooler port 5432; Connect dashboard juga menampilkan transaction pooler port 6543. Perbedaan hostname/mode pooler tidak berarti project berbeda.
- Backup custom `pg_dump` berhasil dibuat, didekripsi secara lokal untuk verifikasi hash, dan diverifikasi kembali melalui HMAC setelah dipindahkan. Tidak ada plaintext tersisa.
- Restore penuh **NOT VERIFIED**: PostgreSQL lokal tidak menyediakan ekstensi Supabase `supabase_vault`. Restore schema `public` berhasil pada PostgreSQL lokal disposable setelah mengecualikan 427 entri FK historis yang gagal divalidasi dan tanpa ACL archive (`--no-acl`). Ledger lokal berubah dari 24 ke 34; migration runner menerapkan 025–034 berurutan. Enam RPC inti terdeteksi; RLS aktif dan hak SELECT/EXECUTE anon serta authenticated ditolak pada salinan lokal.
- Validasi lokal tersebut tidak membuktikan kondisi efektif Supabase: ACL/RLS/grants/RPC production, Auth role, service role, dan isolasi tenant **NOT VERIFIED**.
- Probe konfigurasi `NODE_ENV=test` menolak URL remote dan menerima hanya `127.0.0.1:55432/madrasaqu_rbac_test` dengan flag lokal eksplisit.

## Backup dan pemisahan kredensial

Backup terenkripsi berada di `~/Library/Application Support/Madrasaqu/Program 02 Backups/madrasaqu-db-20261208.dump.enc`; HMAC ada pada file `.hmac` di sebelahnya. Folder berizin 700, file 600. Enkripsi AES-256-CBC/PBKDF2 600.000 iterasi; integritas HMAC-SHA256. Kunci tersimpan pada macOS Keychain, label `madrasaqu-release-backup-2026-12-08`. Jangan memasukkan backup, HMAC, atau kunci ke Git. Simpan salinan cadangan sesuai kebijakan penyimpanan owner sebelum direktori perangkat dibersihkan.

`DATABASE_URL` production dipindahkan ke Keychain label `madrasaqu-production-database-url-2026-12-08`; nilai lokal `.env` sekarang kosong dan `.env` diabaikan Git. Nilai JWT/Supabase sebelumnya yang sumber lingkungannya tidak dapat dipastikan dikarantina di Keychain label `madrasaqu-unclassified-dotenv-credentials-2026-12-08`, tidak dipakai konfigurasi dev/test. Saat `NODE_ENV=test`, dotenv tidak dibaca; koneksi test lokal mensyaratkan `MADRASAQU_LOCAL_PG_TEST=1` dan host/port/database `127.0.0.1:55432/madrasaqu_rbac_test`. Runner PostgreSQL lokal menetapkan URL tersebut sendiri.

## Integritas data snapshot

| Relasi | Record orphan | Bukti dan schema | Penanganan minimum yang direkomendasikan |
|---|---:|---|---|
| `admission_enquiries.source_id → admission_sources.id` | 8 dari 8 enquiry | Query baca-saja production menghasilkan 8; constraint tercatat tervalidasi. Migration 024 menjadikan `source_id` nullable dengan `ON DELETE SET NULL`. | Cocokkan hanya berdasarkan `school_id` dan sumber PPDB yang dapat dibuktikan. Jika asal tidak diketahui, set `source_id=NULL` pada perubahan terpisah yang disetujui owner; pertahankan enquiry. Jangan hapus lead. |
| `asset_assignments.asset_id → assets.id` | 1 dari 1 assignment pada snapshot | Ditemukan saat restore FK dan dihitung ulang pada salinan lokal snapshot. Migration 021 menetapkan `asset_id NOT NULL` dan `ON DELETE CASCADE`. | Cocokkan melalui `school_id` serta tag/serial aset yang otoritatif. Rebuat parent asset hanya jika data sumber mendukung; jangan null-kan atau hapus assignment. |
| `asset_maintenance.asset_id → assets.id` | 1 dari 1 maintenance pada snapshot | Ditemukan saat restore FK dan dihitung ulang pada salinan lokal snapshot. Migration 021 menetapkan `asset_id NOT NULL` dan `ON DELETE CASCADE`. | Cocokkan dengan aset yang sama melalui bukti inventaris. Jika tidak dapat dipastikan, tahan perbaikan dan minta keputusan owner; jangan menghapus riwayat maintenance. |

Belum ada perbaikan data yang dijalankan. Ketidaksesuaian antara FK PPDB `convalidated=true` dan orphan yang dihitung perlu ditelusuri saat review integrasi; mekanisme yang menghasilkan kondisi itu **NOT VERIFIED**. Jangan menonaktifkan constraint. Hasil query dan solusi di atas hanya rencana untuk review, bukan izin menulis production.

## Permission operasional

Mapping kebijakan yang disepakati, bukan bukti assignment akun nyata:

- Dynamic RBAC dan role kustom dipertahankan. Global Super Admin tetap berbeda dari admin lembaga.
- Direktur dapat mengelola izin yang didelegasikan secara eksplisit hanya dalam scope lembaganya.
- Scope cabang, kelas, dan mapel berasal dari assignment pengguna; tidak dari nama role saja.
- Pengguna PPDB/keuangan/inventory/aset menerima permission operasional sesuai tugas dan penugasan yang disetujui; jangan memberi permission sensitif otomatis.
- Siswa diterima sah boleh login sebelum rombel, tanpa membership administratif; akses akademik menunggu assignment kelas/mapel.

Roster akun dan grant efektif belum tersedia untuk dicocokkan: penugasan permission operasional **NOT VERIFIED**. Antigravity perlu membuat matriks account → role → permission → school/branch/class/subject scope dari daftar owner, lalu minta persetujuan owner sebelum grant.

## Blocker release dan urutan Antigravity

Belum layak release ke production. Yang masih **NOT VERIFIED**: restore penuh Supabase; orphan/FK historis; ACL/RLS/grants/RPC efektif di Supabase; penugasan permission akun; browser QA untuk mutasi PPDB/keuangan; kompatibilitas deployment dan rollback.

1. Verifikasi branch `codex/security-backend-improvement` dan commit source `c604623`; review diff serta handover ini. Jangan mengulang suite yang sudah dibuktikan kecuali source berubah.
2. Siapkan restore penuh pada lingkungan Supabase staging yang disetujui, dengan ekstensi Supabase yang sesuai. Verifikasi backup, schema dan `_schema_migrations` terlebih dahulu.
3. Rekonsiliasi tiga relasi orphan di atas dengan owner; jangan menghapus data atau menulis production tanpa persetujuan eksplisit.
4. Validasi urutan 025–034, RPC, grants/RLS, service role, anon/authenticated, tenant/branch isolation, workflow dan permission matrix menggunakan fixture fiktif. Jalankan browser QA mutasi yang belum tercakup.
5. Siapkan backup dan catat assignment sebelum release. Setelah persetujuan owner, terapkan migrasi numerik berurutan satu kali, verifikasi ledger/ACL/RLS, deploy artifact kompatibel, lalu smoke login, PPDB, Fees, inventory, aset, dan role demo.
6. Jika ada regresi aplikasi, rollback artifact hanya ke versi yang kompatibel dengan RPC/schema baru. Migration tidak dibatalkan dengan rollback aplikasi; gunakan forward fix. Jangan drop tabel operasi/idempotensi atau melonggarkan guard. Restore backup adalah prosedur pemulihan terpisah dengan persetujuan owner.

Antigravity bertanggung jawab atas integration review, release preparation, GitHub, Supabase, Render, Hostinger, dan deployment setelah persetujuan owner. Codex tidak melakukan push, merge, atau deployment pada checkpoint ini.
