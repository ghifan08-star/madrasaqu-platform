# Checkpoint 19 — validasi release, navigasi domain, dan portabilitas lokal

HEAD awal sesi `df97544`; `7ad733a` adalah checkpoint kode role atomik sebelumnya. Branch tetap `fix/first-customer-uat-corrective`. Perubahan owner/Antigravity modified dan untracked dipertahankan. Tidak ada push, merge, deployment, migration/data production, atau pembacaan secret.

## Perubahan

- Navigasi 44 workspace pada domain presensi, jadwal, keuangan, ujian, komunikasi dan transport kini mengacu ke permission endpoint domain, bukan `classes.view`/`users.view` generik. Sidebar dan workspace tab yang dibuka lewat shortcut atau disimpan memakai satu gate yang sama; tab tanpa izin menampilkan penjelasan. Mode Demo tetap menampilkan modul simulasi dan platform-owner tidak diperluas.
- Guard database `NODE_ENV=test` menerima nama fixture `madrasaqu_audit` dan `madrasaqu_corrective_057_clean` hanya pada loopback port 55439 dengan flag `MADRASAQU_LOCAL_PG_TEST=1`, sehingga tes PG tidak perlu mode development yang memuat `.env`.

## Bukti

- Tes frontend navigasi 2/2, seluruh tes frontend terdaftar 7/7, `npm run build`, `npm run test:backend` 322/322 lulus. Dua puluh empat kode permission navigasi baru ada pada katalog PostgreSQL 057.
- Tes HTTP PostgreSQL guru: tanpa assignment, assignment aktif, lintas cabang, direct ID, pencarian dan pencabutan lulus. Enam projection fees dan dua exams PG lulus. Rekonsiliasi 110 kode literal route/UI terhadap 156 permission PG: 0 missing.
- Backup/restore `pg_dump -Fc` dan `pg_restore` pada database disposable lokal lulus. 130 tabel, 568 baris, 57 migration, 156 permission cocok pada putaran pertama. Putaran kedua dengan satu credential fiktif: 130 tabel, 569 baris, 437 foreign key, checksum SHA-256 seluruh isi tabel sama, hash password persis terjaga dan verifikasi password berhasil. Tidak ada plaintext password dicetak.
- Baseline load lokal: 200 request `/health` PostgreSQL dengan 10 klien paralel, 0 gagal, 0,758 detik, 264 request/detik, p50 11,4 ms, p95 82,9 ms, p99 306,9 ms, RSS proses 71→100 MiB. Ini hanya loopback health, **bukan** simulasi 10 sekolah atau kapasitas produksi.

## Batas berikutnya

Provider Supabase aktif/staging tidak tersedia dalam sesi ini. Snapshot production representatif tidak tersedia; upgrade migration pada fixture lokal sudah dilakukan di checkpoint 31–48, tetapi belum menggantikan uji snapshot. Pengujian 21 repository operasi per metode, matriks semua role/endpoints, workflow lintas modul dan browser 56 halaman belum lengkap. Release tetap BLOCKED. Storage legacy memerlukan keputusan hak akses/backfill; data ALFALAH hanya boleh direkonsiliasi read-only.
