# Checkpoint 51 — Validasi operasional lokal (11 Desember 2026)

Branch `fix/first-customer-uat-corrective`, baseline `7dda06c`. Baca matriks dan laporan dalam `docs/qa/final-release-validation/` untuk disposition; checkpoint ini mencatat bukti baru tanpa menaikkan gate release menjadi PASS. Perubahan owner/Antigravity di working tree tidak disentuh. Tidak ada mutasi production, push, merge, atau deployment.

## Jalur runtime yang dibuktikan

- Render Dashboard read-only: service `madrasaqu-platform` live commit `22ffb21`; nama key `DATABASE_URL` ada, `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` tidak ada; log startup menunjukkan PostgreSQL active/connected. Nilai env tidak dibuka. Jadi backend terpasang memakai koneksi PostgreSQL langsung, bukan PostgREST. Host fisik DB tidak diverifikasi. Jalur Storage production secara source membutuhkan dua key Supabase yang tidak ada dan gagal tertutup; belum diuji provider aktif.
- Mode Demo tetap memori browser, terpisah dari jalur PostgreSQL sekolah. Adapter PostgREST dan Storage existing tetap ada. Kesiapan Render sekarang dipisahkan dari kesiapan migrasi VPS.

## Fixture dan tes nyata

- Database disposable: PostgreSQL lokal port `55439`, DB `madrasaqu_corrective_057_clean`, clean migration 001–057. Sembilan akun fiktif DPA/GWI dibuat untuk admin sekolah, admin cabang, Director, Teacher, Finance, Staff, Student, Parent, dan admin tenant asing. Kredensial acak untuk run baru disimpan hanya pada file lokal mode 0600. Manifest/password run ini ada di `/private/tmp/mq-release-operational-fixture.json` dan `/private/tmp/mq-release-operational-password`. Script guard menolak database selain disposable ini. Fixture tetap ada agar retest berikutnya tidak perlu login owner.
- Browser lokal non-Demo membuka 56/56 halaman worklist dengan heading/empty state, tanpa console error pada batch. Itu hanya smoke navigasi. Halaman Jabatan: create browser→PG→API→refresh→relogin→restart backend PASS; tenant lain tidak melihat record. CRUD jabatan kedua via HTTP→PG PASS, PUT lintas tenant ditolak 400 tanpa perubahan PG. Sisa operasi browser halaman ini dan 55 halaman lain belum diuji penuh.
- HTTP memakai sembilan principal; anon 401, empat role tidak berizin 403 pada Jabatan, direct ID user DPA↔GWI 403, header cabang lain untuk Branch Admin 403. Sebelas domain GET (akademik, keuangan, ujian, perpustakaan, inventaris, aset, transport, komunikasi, PPDB, presensi, jadwal) 200. Ini smoke baca, bukan E2E transaksi domain tersebut.
- API membuat sesi, kelas, rombel, mata pelajaran dan dua relasi akademik; enam tabel PG berisi record; API tenant sah membaca dan tenant asing tidak melihat. Browser sesi melihat record setelah restart.
- Bug nyata: `DATE` PG menjadi instant bergeser sehari pada JSON. `PostgresDatabaseClient` kini mem-parse OID 1082 sebagai `YYYY-MM-DD` string, `TIMESTAMPTZ` tetap instant. API dan browser setelah restart menampilkan tanggal tepat.
- `npm run build` PASS; backend 322/322 PASS; frontend 7/7 PASS; tes PG DATE 1/1 PASS; live HTTP multi-role/CRUD/11 GET PASS. Bukti output lokal `/private/tmp/mq-release-{build,backend-test,frontend-test,http-test}.log`. File temp tidak dimasukkan Git/ZIP.

## Sisa gate

**NO-GO**. Pengujian per metode seluruh 21 repository, operasi 55 halaman, matriks 395 route, workflow PPDB→enrollment→presensi→fees→nilai/rapor, provider Storage terisolasi, snapshot upgrade representatif, storage legacy, dan independent customer acceptance masih BLOCKED/NOT TESTED. ALFALAH read-only; tidak ada klaim data hilang. Lanjutkan dari matriks yang ada, bukan audit ulang. Kebutuhan owner terkumpul pada `Remaining-Release-Blockers.md`.
