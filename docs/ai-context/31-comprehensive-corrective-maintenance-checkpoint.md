# Checkpoint lokal Comprehensive Corrective Maintenance — 11 Desember 2026

## Status program

Implementasi corrective maintenance **sedang berlangsung** pada branch `fix/first-customer-uat-corrective`, dimulai dari HEAD `22ffb21`. Tidak ada push, merge, deployment, migrasi production, perubahan ALFALAH, atau pembacaan secret. Perubahan owner/Antigravity yang sudah ada pada awal kerja tetap dipertahankan dan tidak menjadi bagian checkpoint kode ini.

Baseline adalah handover 30, audit teknis terkonsolidasi dan ZIP pelanggan Extended UAT. Hasil audit sebelumnya tidak diulang secara menyeluruh. Bukti berikut hanya berlaku pada source dan PostgreSQL disposable lokal; **bukan** independent customer acceptance atau commercial readiness.

## Perbaikan yang telah diimplementasikan

| Temuan | Perubahan source | Bukti saat checkpoint | Batas |
|---|---|---|---|
| AUD-SEC-01 / CAT-14 | Teacher dengan `users.view` memperoleh roster siswa hanya bila assignment aktif pada sesi berjalan, cabang yang diizinkan, kelas/rombel dan enrollment yang cocok. List, search, `/users/:id`, profil detail, akses login dan relasi wali memakai pembatasan yang sama. | Tes memory/HTTP dan tes HTTP PostgreSQL: tanpa assignment kosong; assignment aktif hanya siswa yang cocok; siswa cabang lain dan direct ID ditolak; pencabutan mengosongkan hasil. | Ekspor, dashboard agregat, portal, seluruh variasi role/tenant dan browser belum diretest lengkap. |
| AUD-UI-01 / CAT-15 | Shortcut Dashboard dan item sidebar Loket mengikuti izin keuangan. Tab yang sudah terbuka menampilkan alasan akses bila izin hilang. | Build frontend lulus. Backend fees tanpa izin sebelumnya 403 pada audit; retest browser baru belum dilakukan. | Direct tab dan visual browser belum diverifikasi. |
| AUD-SEC-02 | Upload dan signed URL membutuhkan izin pengelolaan pengguna, school context, kategori/ukuran/MIME sah; storage cloud gagal tertutup tanpa fallback memori production. Path lintas tenant/traversal ditolak. | Tes HTTP Teacher tanpa izin 403; build lulus. | **Object ownership/branch ACL belum tuntas**; signed URL untuk pengelola sekolah masih berdasarkan tenant dan izin umum. Uji adapter cloud belum dilakukan. |
| AUD-SEC-03 | Katalog platform hanya mengirim `is_public=true` kepada akun non-platform owner. | Tes HTTP dengan setting privat fiktif: nilai tidak dikirim. | Seluruh metadata feature belum diklasifikasi publik. |
| AUD-RBAC-01 | Migration 048 menambah 16 kode permission route tanpa grant role; migration 050 mengaktifkan RLS dan ACL counter baru. | Clean/upgrade PostgreSQL lokal lulus; 16 kode ada, 0 grant baru; ledger 50; counter `relrowsecurity=true`. | Matriks efektif seluruh role dan entitlement belum lengkap; production tidak dimigrasi. |
| AUD-FEE-01 / AUD-EXM-01 | Enam query fees tidak lagi membaca `users.universal_id`; properti kompatibilitas di JSON bernilai `null` sampai kontrak identifier resmi diputuskan. Nilai/hasil membaca `profile_photo_url AS avatar_url` dari schema resmi. | Tes PostgreSQL menjalankan enam projection fees dan dua enrichment exams tanpa error kolom. | Alur transaksi tagihan, pembayaran, rapor dengan fixture penuh belum selesai; kontrak `universal_id` perlu keputusan produk. |
| AUD-DATA-01 / EXT-01 | Migration 049 membuat high-water counter per sekolah/tahun; alokasi dan INSERT copy dalam satu transaksi PostgreSQL. Cabang Supabase create/update copy kini gagal tertutup. Constraint unik lama tetap. | Delapan create paralel pada PostgreSQL: 8 insert, 8 kode unik, 0 unique violation; readback repository baru 8. | Asal kode Phase 1 ALFALAH tetap belum diketahui; uji failpoint dan ID historis belum lengkap. |
| AUD-CFG-01 / AUD-CFG-02 | Route settings khusus tidak lagi tertangkap route generik. Academic-session membaca PostgreSQL dan menulis dua bulan atomik pada PG; input 1–12 dan school scope divalidasi. | Tes HTTP route khusus lulus; tes PG readback serta rollback saat write kedua gagal lulus. | Supabase-only masih dua write; restart backend/browser/login ulang belum diretest. Nilai historis Indonesia/India tidak diubah. |
| AUD-SES-01 / CAT-16 | Timeout mencakup `fetch` **dan** parsing body JSON. Upload PPDB menunggu FileReader/API dan memakai `file_url` yang benar. | Tes body yang tidak selesai mengembalikan `REQUEST_TIMEOUT`, bukan spinner tak terbatas; build lulus. | Pemicu pelanggan, PWA, browser refresh dan pergantian akun belum dibuktikan. |

## Verifikasi

- `npm run build`: lulus backend TypeScript dan frontend Vite; warning PostCSS dan bundle >500 kB tetap ada.
- `npm run test:backend`: **314/314 lulus** setelah empat tes baru; `tsx` membutuhkan eksekusi di luar sandbox karena IPC/socket EPERM. Jalankan ulang setelah perubahan berikutnya.
- `node --import tsx --test packages/frontend/tests/api-body-timeout.test.ts`: 1/1 lulus.
- PostgreSQL 17 disposable lokal port 55439: upgrade 047→050, clean 001→049 lalu 050, dan rerun 0 applied/49 skipped sebelum 050 lulus. Uji kode permission, ACL/RLS, settings rollback, query fees/exams, Teacher HTTP, dan concurrency copy lulus. Database `madrasaqu_audit` dan `madrasaqu_corrective_clean` hanya fixture lokal.
- `git diff --check`: lulus. Belum ada browser operational retest untuk perubahan ini.

## Disposition 14 kelompok audit pada checkpoint

| Kelompok | Status |
|---|---|
| AUD-SEC-01 | Perbaikan source dan tes terarah; retest luas terbuka |
| AUD-UI-01 | Perbaikan source; browser retest terbuka |
| AUD-DATA-01 | Race generator diperbaiki; asal historis terbuka |
| AUD-ACA-01 | Prerequisite offering/assignment dan riwayat ALFALAH terbuka |
| AUD-SES-01 | Fault body ditangani; pemicu kejadian pelanggan terbuka |
| AUD-HIST-01 | Menunggu backup/audit trail/UUID/versi deploy read-only; tanpa koreksi data |
| AUD-INV-01 | SKU mandiri legal; invariant produk dan workflow lanjutan menunggu keputusan |
| AUD-CFG-01 | Route diperbaiki; persistence/relogin browser dan nilai historis terbuka |
| AUD-FEE-01 | Projection diperbaiki; transaksi positif dan kontrak identifier terbuka |
| AUD-SEC-02 | Route dan fail-closed diperkuat; ownership object/cloud blocker |
| AUD-SEC-03 | Setting nonpublik difilter; klasifikasi feature terbuka |
| AUD-CFG-02 | PostgreSQL atomic; Supabase-only dan restart retest terbuka |
| AUD-RBAC-01 | Katalog 16 lengkap pada clean PG; matriks efektif luas terbuka |
| AUD-EXM-01 | Projection diperbaiki; workflow nilai/rapor penuh terbuka |

## Pekerjaan berikutnya dan release blocker

1. Selesaikan storage object ownership/branch ACL, audit akses siswa pada dashboard/export/portal, permission seluruh endpoint dan multi-role, lalu tes positif/negatif PostgreSQL dan browser.
2. Audit operasi aktual 21 repository; hilangkan fallback memori production yang tersisa, uji transaksi/idempotency/failure dan workflow lintas modul.
3. Verifikasi settings dan sesi melalui API→PG→readback→browser→refresh→logout/login→restart backend; koreksi kasus false success lain.
4. Jalankan retest teknis 56 halaman/submodul dengan prasyarat, akun operasional non-Demo dan PostgreSQL; tandai blocker spesifik. Pertahankan traceability MQ/EXT/CAT/AUD dan bedakan bukti pelanggan.
5. ALFALAH: bandingkan backup/snapshot, audit trail, UUID dan versi backend secara **read-only** sebelum merekomendasikan recovery per record. Jangan menyimpulkan data hilang atau membuat ulang record.
6. Siapkan laporan final, ZIP, rencana backup/rollback dan handover Antigravity hanya setelah gate terpenuhi. P1 keamanan/integritas yang tersisa adalah release blocker. Tidak ada izin push/merge/deploy/production migration.

Keputusan owner yang diperlukan nanti: kontrak `universal_id`, hak baca/ownership storage per objek, invariant SKU–produk, serta koreksi spesifik ALFALAH bila bukti historis ditemukan. Perubahan default lokalisasi, pajak, skala nilai dan grant sensitif tidak dilakukan.
