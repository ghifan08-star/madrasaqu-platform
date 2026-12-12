# Final Release Validation Report — Madrasaqu

**Tanggal:** 11 Desember 2026 WIB
**Branch:** `fix/first-customer-uat-corrective`
**Status keseluruhan:** **BLOCKED / NO-GO** untuk release pelanggan dan migrasi VPS. Tidak ada push, merge, deployment, migrasi atau mutasi production.

## Executive summary dan koreksi HEAD

HEAD saat mulai sesi eksekusi operasional ini adalah `7dda06c`. Riwayat sebelumnya: `7ad733a` kode role atomik, `df97544` laporan corrective maintenance, `ba6d186` gate permission navigasi. Setiap commit setelah laporan ini harus dibaca dari `git log`. Perubahan owner/Antigravity modified/untracked tetap dipertahankan.

Perbaikan yang sudah terverifikasi lokal mencakup scope Teacher, storage ownership fail-closed, setting nonpublik, katalog 16 permission tanpa grant otomatis, query fees/exams sesuai schema, settings PostgreSQL, timeout sesi, counter copy perpustakaan, persistence beberapa repository, rollback/konkurensi penting, dan RPC RBAC 054–057. Sesi ini menutup mismatch navigasi 44 workspace domain terhadap `classes.view`/`users.view`, menambah gate tab langsung dan `HOST` configurable untuk proxy VPS. Browser akun terbatas menemukan refresh sesi gagal ketika `/locations` mengembalikan 403; daftar cabang kini opsional saat 403 tanpa mengabaikan kegagalan auth/network. Dasbor keuangan memuat metrik tanpa meminta daftar tahun ajaran bila izin itu tidak ada, dan menyembunyikan shortcut pembayaran yang tidak sah. Shortcut presensi/nilai pada dasbor utama juga memakai izin domain. Fitur, desain, sidebar flex push, Mode Demo dan adapter existing dipertahankan.

## Gate yang dijalankan

| Gate | Status | Bukti dan batas |
|---|---|---|
| Build/typecheck backend+frontend | PASS | `npm run build`; warning PostCSS dan bundle besar nonkritis. |
| Full automated backend | PASS | `npm run test:backend` setelah checkpoint 55: 322/322 tes, 28 suite; sebagian memakai memory engine. Jalankan dengan izin lokal karena IPC `tsx` ditolak sandbox biasa. |
| Frontend focused regression | PASS | 7/7 pada sesi ini, termasuk gate permission navigasi dan tanggal; browser menguji ulang refresh sesi terbatas dan dasbor keuangan. |
| Clean migration PostgreSQL | PASS | 001–057 pada disposable lokal; 130 tabel, 156 permission. |
| Upgrade migration | PASS lokal, BLOCKED representatif | Clone terkini dari fixture 939 baris dikondisikan ke baseline 056; 057 terpasang, 56 migration skipped, seluruh tabel bisnis cocok. Snapshot production-like tidak tersedia. |
| Backup/restore | PASS lokal, BLOCKED production-like | Dump/restore terbaru 130 tabel/939 baris/9 hash credential/156 permission; checksum isi semua tabel cocok. Lihat `Backup-Restore-Verification.md`. |
| Security regression | PASS parsial, BLOCKED gate | Selain Teacher PG HTTP, sembilan akun fiktif multi-role lokal: finance/staff/student/parent 403 pada jabatan; anon 401; direct ID DPA↔GWI 403; jabatan tidak bocor ke GWI; branch admin ditolak pada header cabang lain. PUT jabatan lintas tenant ditolak 400 dan isi PG tetap utuh. Matriks 395 route belum lengkap. |
| Workflow kritis | PASS parsial, BLOCKED gate | Browser Jabatan/taxonomy, akademik, jadwal V1–V3, PPDB→siswa/enrollment, SPP pos→struktur→3 tagihan→2 pembayaran/kuitansi, piutang/ledger, presensi siswa/guru, perpustakaan author→publisher→category→book→copy→member→issue→return, ujian→struktur→jadwal→nilai→publikasi→rapor, serta komunikasi IN_APP draft→publish→inbox read/ack tersimpan pada PG. Perpustakaan lanjutan reserve→issue→return overdue→fine paid→damaged menunjukkan data browser/PG cocok. API/PG inventaris kategori→SKU→opening→in→out→adjustment membuktikan saldo/ledger; browser read/filter ledger lulus setelah perbaikan envelope. Transportasi kendaraan→pengemudi→rute/halte→alokasi siswa→trip selesai dan Aset klasifikasi→serah/kembali→mutasi→servis→disposal terbukti API/PG; browser masing-masing tujuh halaman menampilkan data/laporan, GPS belum dikonfigurasi. Refresh, relogin dan restart pada bagian terkait lulus. Bug snapshot jadwal, dua proyeksi kuitansi/dasbor, query kelas leger dan agregasi penerima komunikasi cabang diperbaiki. Sebelas domain GET 200 dan tes atomik PG PPDB, aset, fees/refund, stok, impor siswa, RBAC/jadwal lulus. Workflow lain belum end-to-end. |
| Browser | PASS smoke 56/56, BLOCKED workflow | Seluruh 56 halaman worklist dibuka pada akun admin sekolah non-Demo dengan heading/empty state dan 0 console error batch. Halaman 1–11, 13–14, 16–34 dan 36–56 mendapat transaksi/readback, filter atau prerequisite/otorisasi tertentu; 3 halaman lain belum diuji fungsional. Halaman 27–33 mendapat transaksi API/PG tetapi formulir browser belum. Update/delete/filter serta role negatif browser halaman tersebut belum lengkap. |
| Provider staging Supabase | BLOCKED | Tidak ada lingkungan/provider terisolasi yang dapat dipakai; tidak diklaim lulus. |
| Load 10 sekolah | BLOCKED | Health PG lokal 200 request/10 klien bukan 10 tenant; sizing CPU/RAM/storage belum valid. |

## Disposition 14 kelompok audit

| ID | Status saat ini | Dasar |
|---|---|---|
| AUD-SEC-01 | BLOCKED | Teacher PG HTTP scope lulus; export/portal/multi-role/browser masih. |
| AUD-UI-01 | BLOCKED | Browser dua akun terbatas membuktikan gate sidebar; shortcut salah pada dasbor diperbaiki. Seluruh direct tab/role belum. |
| AUD-DATA-01 | BLOCKED | Counter/konkurensi lokal lulus; asal copy historis ALFALAH belum terbukti. |
| AUD-ACA-01 | BLOCKED | Offering→teacher assignment→jadwal berversi pada PostgreSQL fiktif lulus setelah perbaikan transaksi; histori ALFALAH belum direkonsiliasi. |
| AUD-SES-01 | BLOCKED | Timeout/fault/recovery lokal lulus; browser menemukan dan memperbaiki 403 daftar cabang pada refresh akun terbatas. Pemicu kasus pelanggan lain belum. |
| AUD-HIST-01 | BLOCKED | Perlu backup/audit trail/UUID read-only. |
| AUD-INV-01 | EXPECTED BEHAVIOR | SKU tanpa produk legal; dampak dan invariant bisnis menunggu owner. |
| AUD-CFG-01 | BLOCKED | Route/PG persistence baru lulus; nilai historis dan browser luas belum. |
| AUD-FEE-01 | BLOCKED | Enam projection PG lulus; transaksi workflow penuh belum. |
| AUD-SEC-02 | BLOCKED | Owner metadata/mock lulus; provider dan objek legacy belum. |
| AUD-SEC-03 | BLOCKED | Setting privat tersaring lokal; klasifikasi feature publik belum. |
| AUD-CFG-02 | BLOCKED | PG/RPC lulus; provider staging belum. |
| AUD-RBAC-01 | BLOCKED | 16 permission dan 0 grant otomatis lulus; matriks efektif 395 route belum. |
| AUD-EXM-01 | BLOCKED | Nilai→publikasi→rapor siswa fiktif lulus di browser/PG setelah perbaikan dropdown kelas leger; role/tenant negatif, cetak dan lifecycle penuh belum. |

Status keseluruhan tiap kelompok menuntut gate lengkap, meski subtes tertentu PASS. Matriks 36 pelanggan, 21 repository, 56 halaman dan multi-role ada pada dokumen terpisah di folder ini. Tidak ada klaim 100% coverage atau independent customer acceptance. `Customer-Findings-Retest-Matrix.md` mencatat CAT-13 PASS berdasarkan checkpoint pelanggan sebelumnya dan MQ-09 EXPECTED BEHAVIOR sebagai evidence ID; seluruh baris lain memiliki alasan BLOCKED/NOT TESTED. Browser smoke 56 halaman tidak menaikkan temuan pelanggan menjadi PASS tanpa skenario pelanggan spesifik.

## Persistence dan portabilitas

**Runtime Render aktual (read-only 11 Desember):** live commit `22ffb21`; key `DATABASE_URL` ada, key Supabase URL/service-role tidak ada, log startup menunjukkan PostgreSQL aktif/tersambung. Backend memakai PostgreSQL langsung, bukan adapter PostgREST. Host fisik URL tidak dibuka; dokumen lama menyebut pooler Supabase. Adapter Supabase/PostgREST dan Supabase Storage dipertahankan. Karena dua key Supabase tidak ada di Render, jalur upload production saat ini gagal tertutup menurut source `storage.service.ts`; pengujian provider aktif tetap BLOCKED. PostgreSQL dapat di-dump/restore lokal tanpa dependency wajib Supabase pada data inti, sedangkan portabilitas file belum siap. Mode Demo hanya browser memory. Gate infrastruktur Render/Supabase saat ini dan rencana VPS dipisahkan dalam `VPS-Migration-Readiness-Report.md`.

**Bug DATE yang ditemukan lewat browser:** record sesi akademik `2026-07-01`/`2027-06-30` tersimpan benar sebagai PostgreSQL `DATE`, tetapi driver `pg` mengubahnya menjadi instant `2026-06-30T17:00Z`/`2027-06-29T17:00Z` pada JSON. Pool PostgreSQL kini mem-parse OID 1082 sebagai string `YYYY-MM-DD`, sementara `TIMESTAMPTZ` tetap `Date`. Tes PG khusus 1/1, readback HTTP, browser setelah restart, build, regresi backend 322/322, dan tes frontend 7/7 menunjukkan perilaku benar. Ini perbaikan boundary data seluruh repository PostgreSQL, tanpa mengubah schema/data lama.

## Final recommendation, blocker dan keputusan owner

**NO-GO.** P1 keamanan, storage, persistence/provider, workflow, 56 halaman dan snapshot upgrade masih release blocker; lihat `Remaining-Release-Blockers.md`. `Non-Critical-Backlog.md` memisahkan optimasi yang tidak membenarkan penurunan gate. ALFALAH tetap read-only dan tidak boleh direimport atau disimpulkan hilang tanpa bukti; lihat `ALFALAH-Reconciliation-Report.md`.

Keputusan owner dikelompokkan sekali pada dokumen blocker: hak dokumen legacy/sharing, invariant SKU dan identifier, default historis, sasaran RPO/RTO/load, serta tindakan ALFALAH setelah kronologi terbukti. Antigravity mendapat urutan tes staging, migration, restore, keamanan, browser dan release dalam `Antigravity-Deployment-Handover.md`. Release hanya dapat dipertimbangkan setelah setiap blocker memiliki bukti PASS pada lingkungan representatif dan owner memberi izin tindakan production secara terpisah.
