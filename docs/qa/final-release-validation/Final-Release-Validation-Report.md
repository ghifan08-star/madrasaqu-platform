# Final Release Validation Report — Madrasaqu

**Tanggal:** 11 Desember 2026 WIB; validasi operasional lanjutan 12 Desember 2026 WIB
**Branch:** `fix/first-customer-uat-corrective`
**Status keseluruhan:** **BLOCKED / NO-GO** untuk release pelanggan dan migrasi VPS. Tidak ada push, merge, deployment, migrasi atau mutasi production.

## Executive summary dan koreksi HEAD

HEAD saat mulai sesi eksekusi operasional ini adalah `7dda06c`. Riwayat sebelumnya: `7ad733a` kode role atomik, `df97544` laporan corrective maintenance, `ba6d186` gate permission navigasi. Setiap commit setelah laporan ini harus dibaca dari `git log`. Perubahan owner/Antigravity modified/untracked tetap dipertahankan.

Perbaikan yang sudah terverifikasi lokal mencakup scope Teacher, storage ownership fail-closed, setting nonpublik, katalog 16 permission tanpa grant otomatis, query fees/exams sesuai schema, settings PostgreSQL, timeout sesi, counter copy perpustakaan, persistence beberapa repository, rollback/konkurensi penting, dan RPC RBAC 054–057. Sesi ini menutup mismatch navigasi 44 workspace domain terhadap `classes.view`/`users.view`, menambah gate tab langsung dan `HOST` configurable untuk proxy VPS. Browser akun terbatas menemukan refresh sesi gagal ketika `/locations` mengembalikan 403; daftar cabang kini opsional saat 403 tanpa mengabaikan kegagalan auth/network. Dasbor keuangan memuat metrik tanpa meminta daftar tahun ajaran bila izin itu tidak ada, dan menyembunyikan shortcut pembayaran yang tidak sah. Shortcut presensi/nilai pada dasbor utama juga memakai izin domain. Fitur, desain, sidebar flex push, Mode Demo dan adapter existing dipertahankan.

## Gate yang dijalankan

| Gate | Status | Bukti dan batas |
|---|---|---|
| Build/typecheck backend+frontend | PASS | `npm run build`; warning PostCSS dan bundle besar nonkritis. |
| Full automated backend | PASS | Gate ulang 12 Desember: `npm run test:backend` 323/323 tes, 28 suite; sebagian memakai memory engine. Test HTTP/PG operasional pada checkpoint 59–66 dijalankan terpisah. |
| Frontend focused regression | PASS | Gate ulang 12 Desember: `node --import tsx --test packages/frontend/tests/*.test.ts` 7/7; browser retest keringanan, statistik nilai, POS dan modul terkait pada fixture non-Demo. |
| Clean migration PostgreSQL | PASS | 001–057 pada disposable lokal; 130 tabel, 156 permission. |
| Upgrade migration | PASS pada clone snapshot 047→057, restore sumber FAIL | Snapshot production read-only dipulihkan secara parsial pada clone karena dua FK sumber melanggar referensi; migration engine menerapkan 048–057 (10 applied/47 skipped). Jumlah/hash seluruh 127 tabel bisnis lama tetap identik, ledger 57 dan dua tabel baru terbentuk. Ini membuktikan SQL upgrade pada data tersebut, bukan kesiapan full restore. |
| Backup/restore | PASS fixture lokal; FAIL snapshot representatif utuh | Arsip production 817.298 byte lulus pemindaian penuh, tetapi `pg_restore` gagal membangun dua FK akibat 8+1 referensi yatim yang juga dikonfirmasi query read-only production. Rollback clone kembali ke 047 mempertahankan hash 128 tabel/2.716 baris, tetapi tetap gagal pada dua FK. Lihat `Backup-Restore-Verification.md`. |
| Security regression | PASS parsial, BLOCKED gate | Selain Teacher PG HTTP, sembilan akun fiktif multi-role lokal: finance/staff/student/parent 403 pada jabatan; anon 401; direct ID DPA↔GWI 403; jabatan tidak bocor ke GWI; branch admin ditolak pada header cabang lain. PUT jabatan lintas tenant ditolak 400 dan isi PG tetap utuh. Matriks 395 route belum lengkap. |
| Workflow kritis | PASS parsial, BLOCKED gate | Browser Jabatan/taxonomy, akademik, jadwal V1–V3, PPDB→siswa/enrollment, SPP pos→struktur→tagihan→pembayaran/kuitansi/piutang→adjustment/refund, presensi siswa/guru, perpustakaan author→publisher→category→book→copy→member→issue/return→reserve/overdue fine/damaged, ujian→struktur→jadwal→nilai→publikasi→rapor/statistik, serta komunikasi IN_APP draft→publish→inbox read/ack tersimpan pada PG. Inventaris kategori→SKU→opening→in→out→adjustment→SO fulfilled membuktikan saldo/ledger dan idempotency; browser form empat master dan tiga transaksi stok kini lulus, API/PG readback setelah restart cocok. Transportasi kendaraan→pengemudi→rute/halte→alokasi siswa→trip selesai dan Aset klasifikasi→serah/kembali→mutasi→servis→disposal terbukti API/PG; browser masing-masing tujuh halaman menampilkan data/laporan, GPS belum dikonfigurasi. Refresh, relogin dan restart pada bagian terkait lulus. Bug snapshot jadwal, proyeksi kuitansi/dasbor, query kelas leger, agregasi penerima komunikasi, metadata adjustment, pencarian tagihan dan statistik ujian diperbaiki. Operasi penuh tiap domain belum end-to-end. |
| Browser | PASS smoke 56/56 dan fungsi parsial 56/56, BLOCKED operasi penuh | Seluruh 56 halaman worklist dibuka pada akun admin sekolah non-Demo dengan heading/empty state dan 0 console error batch. Semua baris memiliki transaksi/readback, filter atau prerequisite/otorisasi tertentu. Form browser inventaris 27–33 kini lulus dengan PG/API, refresh dan restart terarah. Klasifikasi cakupan halaman: **PASS lengkap 0, PARTIAL 54, FAIL 0, BLOCKED 2, NOT TESTED seluruh halaman 0**. Variasi operasi, peran dan data besar yang tercantum per baris belum semuanya diuji. |
| Provider staging Supabase | PARTIAL | Proyek `madrasaqu-staging` Free/Healthy di Singapura dibuat owner. Clean migration 001–057 lulus (57 applied). Percobaan Storage pertama memakai key publik sehingga create bucket ditolak RLS; skrip kini menolak key yang bukan legacy `service_role` proyek staging. Uji provider dengan key yang benar belum PASS. Staging sementara dan tidak menjadi dependensi production. |
| Load 10 sekolah | BLOCKED | Health PG lokal 200 request/10 klien bukan 10 tenant; sizing CPU/RAM/storage belum valid. |

Gate build backend/frontend ulang 12 Desember lulus (`npm run build`, TypeScript keduanya); warning PostCSS dan ukuran bundle tetap nonkritis. Upgrade snapshot production representatif kini **PASS pada migration SQL/data**, tetapi backup/restore utuh **FAIL** karena inkonsistensi FK sumber; Storage provider staging dan load 10 tenant tetap BLOCKED. File tes HTTP operasional menjaga guard `NODE_ENV=test`, flag lokal, loopback 55439 dan nama database disposable; password fixture tetap di `/private/tmp`, tidak masuk Git/ZIP.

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

**Runtime Render aktual (read-only 11 Desember):** live commit `22ffb21`; key `DATABASE_URL` ada, key Supabase URL/service-role tidak ada, log startup menunjukkan PostgreSQL aktif/tersambung. Backend memakai PostgreSQL langsung, bukan adapter PostgREST. Host fisik URL tidak dibuka; dokumen lama menyebut pooler Supabase. Adapter Supabase/PostgREST dan Supabase Storage dipertahankan. Karena dua key Supabase tidak ada di Render, jalur upload production saat ini gagal tertutup menurut source `storage.service.ts`; pengujian provider aktif tetap BLOCKED. Snapshot PostgreSQL dapat di-dump lokal tanpa dependency wajib Supabase pada data inti, tetapi full restore gagal pada dua FK sumber. Semua kolom URL/path berkas bertipe teks yang terdaftar pada snapshot kosong; `user_documents` dan `asset_documents` berisi 0 baris. Ini bukan bukti tidak ada objek di provider lain. Portabilitas file belum siap. Mode Demo hanya browser memory. Gate infrastruktur Render/Supabase saat ini dan rencana VPS dipisahkan dalam `VPS-Migration-Readiness-Report.md`.

**Bug DATE yang ditemukan lewat browser:** record sesi akademik `2026-07-01`/`2027-06-30` tersimpan benar sebagai PostgreSQL `DATE`, tetapi driver `pg` mengubahnya menjadi instant `2026-06-30T17:00Z`/`2027-06-29T17:00Z` pada JSON. Pool PostgreSQL kini mem-parse OID 1082 sebagai string `YYYY-MM-DD`, sementara `TIMESTAMPTZ` tetap `Date`. Tes PG khusus 1/1, readback HTTP, browser setelah restart, build, regresi backend 322/322, dan tes frontend 7/7 menunjukkan perilaku benar. Ini perbaikan boundary data seluruh repository PostgreSQL, tanpa mengubah schema/data lama.

## Final recommendation, blocker dan keputusan owner

**Private alpha tertutup:** workflow inti yang telah diuji dapat dipakai untuk pengujian terkontrol pada fixture; deployment tetap menunggu izin owner dan pemeriksaan akhir infrastruktur. Upload berkas pada Render saat ini belum operasional karena key Storage tidak ada. **Pelanggan sungguhan: NO-GO** sampai Storage/provider, matriks keamanan operasional yang relevan, dan dua referensi FK sumber diperbaiki lewat rencana data yang disetujui lalu full restore/rollback diulang; independent customer acceptance belum dijalankan. **VPS:** kesiapan migrasi masa depan tetap PARTIAL/BLOCKED, tetapi bukan blocker otomatis untuk penggunaan Render/Hostinger/Supabase sekarang. Lihat `Remaining-Release-Blockers.md` untuk tindakan konkret. ALFALAH tetap read-only dan tidak boleh direimport atau disimpulkan hilang tanpa bukti.

Worklist lokal 56 halaman mempunyai disposition dan bukti terbatas per baris, bukan 56 PASS penuh. Dari 13 kelompok workflow pada mandat operasional terakhir, **13 mempunyai bukti jalur inti lokal** (orang sekolah, PPDB, akademik/rombel, presensi, SPP, ujian/rapor, perpustakaan, inventaris/koperasi, aset, transportasi, komunikasi); **2 jalur inti tersebut kini memiliki tes positif lokal**: hubungan wali→pesan→read/ack dan mutasi subscription SaaS oleh platform owner. Portal wali self-service lengkap bukan fitur existing; entitlement fitur serta variasi lain masih PARTIAL. Semua kelompok masih mempunyai variasi skenario sekunder yang PARTIAL. GPS live, Storage provider dan acceptance pelanggan memerlukan fixture/provider/owner. Operasi CRUD variasi sekunder yang tidak terbukti kritis tetap PARTIAL atau backlog, bukan alasan menambah audit baru.

Keputusan owner dikelompokkan sekali pada dokumen blocker: hak dokumen legacy/sharing, invariant SKU dan identifier, default historis, sasaran RPO/RTO/load, serta tindakan ALFALAH setelah kronologi terbukti. Antigravity mendapat urutan tes staging, migration, restore, keamanan, browser dan release dalam `Antigravity-Deployment-Handover.md`. Release hanya dapat dipertimbangkan setelah setiap blocker memiliki bukti PASS pada lingkungan representatif dan owner memberi izin tindakan production secara terpisah.

## Validasi tambahan 12 Desember — checkpoint sesudah `7ec0061`

- **Parent:** fixture wali DPA ditautkan ke siswa terdaftar; audience PARENTS menghasilkan penerima IN_APP. API, PG, browser login wali dan refresh menunjukkan pesan READ/ACKNOWLEDGED; readback setelah restart backend cocok. Akun GWI tidak melihat penerima; wali mendapat 403 untuk daftar wali, plan SaaS, tagihan, dan browser menolak tab kuitansi karena `fees.read`. Tidak ada modul self-service anak/tagihan khusus wali pada frontend existing, sehingga jangan menyebut portal lengkap PASS.
- **SaaS platform owner:** fixture fiktif `users.school_id=NULL`, `is_platform_owner=true` pada database disposable login tanpa kode lembaga. GET plans/tenants/overview, preview dan PUT subscription GWI Pro ACTIVE lulus; PG tepat satu history. Admin sekolah 403, kode lembaga salah dan write stale 409. API/PG readback setelah restart backend lulus. Mutasi entitlement fitur dan browser owner belum diuji.
- **Perbaikan P1 tenant:** `unlinkParentStudent` sebelumnya menghapus relasi hanya menurut parent/student ID. Query PostgreSQL dan cabang memori/Supabase kini mensyaratkan school ID; HTTP direct ID tenant asing tidak menghapus row, tes service 36/36 lulus.

Bukti executable: `packages/backend/tests/release-parent-portal-http.ts` dan `release-platform-owner-http.ts` dengan guard PostgreSQL disposable dan mode `MQ_READBACK_ONLY=1`. Keduanya tidak mengandung password fixture.

- **Entitlement fitur:** platform owner PUT `notifications_whatsapp` pada DPA 200, API/PG dan audit row cocok setelah restart; admin sekolah ditolak 400 tanpa perubahan. Toggle fixture dipulihkan ke nilai awal lewat API. Bukti `release-feature-owner-http.ts`; form browser owner belum diuji.

- **Refund penuh SPP:** `release-fee-full-refund-http.ts` menjalankan refund CASH 100000 pada payment kedua, retry key sama menghasilkan satu row, PG payment REFUNDED dan demand UNPAID/paid 0; tenant asing tidak melihatnya. API/PG readback setelah restart lulus.

- **Rollback rehearsal lokal:** clone dari dump fixture 057 diubah sengaja, dibuang dan dipulihkan; 130 tabel/1.289 row/57 migration/10 credential hash/156 permission identik pada checksum seluruh tabel, 0 FK tidak tervalidasi. Lihat `Backup-Restore-Verification.md`. Ini belum menggantikan clone production representatif.

- **Aktivasi tenant SaaS:** pada fixture GWI disposable, status dibuat INACTIVE hanya untuk setup; preview, penolakan admin sekolah 403, kode salah/stale 409, PUT owner 200 dan audit ACTIVATE satu row lulus. Sekolah kembali ACTIVE; API/PG setelah restart cocok. Bukti mode `MQ_ACTIVATE_TEST=1` dan `MQ_ACTIVATION_READBACK=1` pada `release-platform-owner-http.ts`.

- **Dashboard provider read-only 12 Desember:** akun owner memperlihatkan satu proyek Supabase Free aktif `madrasaqu-db` dan formulir proyek kedua pada organisasi Free. Proyek production belum memiliki bucket/policy Storage; `school_storage_objects` tidak ditemukan dan ledger berisi 47 migration. Render setelah login mengonfirmasi live backend `22ffb21`, key `DATABASE_URL` ada dan dua key Supabase Storage tidak ada; nilai secret tidak dibuka. Owner membuat snapshot read-only yang lulus verifikasi arsip. Query `SELECT` production mengonfirmasi 8 copy buku dan 1 stop transportasi yatim, walau kedua FK validated dan trigger aktif. Clone lokal tidak dapat full restore dua FK itu; upgrade 048–057 tetap lulus pada clone dengan keterbatasan tersebut. Tidak ada mutasi dashboard/database production. Semua orphan yang dihitung pada clone terkait `school_code=MAK`; tidak ada bukti mengaitkannya dengan histori ALFALAH.
