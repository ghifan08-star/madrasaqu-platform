# Antigravity Deployment Handover — jangan deploy dahulu

Branch lokal `fix/first-customer-uat-corrective`. Baseline sesi validasi operasional `7dda06c`; corrective role atomik `7ad733a`, laporan corrective sebelumnya `df97544`. Periksa `git log -1` saat melanjutkan karena checkpoint sesudah ini mengubah HEAD. Tidak ada push/merge/deploy/migration production pada program ini.

1. Baca `Final-Release-Validation-Report.md`, matriks 36/21/56, `Remaining-Release-Blockers.md`, checkpoint 31–49, dan audit baseline. Pertahankan seluruh file owner/Antigravity modified/untracked yang sudah ada; jangan reset/clean.
2. Jalankan provider staging terisolasi dengan migrasi 048–057 terlebih dahulu. Periksa grant EXECUTE RPC, RLS, service role, tenant/scope, file metadata, dan rollback. Jangan memakai provider production untuk mutasi uji.
3. Fixture sembilan principal fiktif DPA/GWI tersedia di PostgreSQL disposable `127.0.0.1:55439/madrasaqu_corrective_057_clean`, manifest/password terpisah di `/private/tmp/mq-release-operational-fixture.json` dan `/private/tmp/mq-release-operational-password` (mode 0600). Script `release-operational-fixture.ts` mensyaratkan guard DB lokal yang sama; jangan gunakan kredensial ini di production atau masukkan ke Git/ZIP. Lanjutkan fixture 10 tenant dan role lengkap, matriks keamanan serta workflow API→PG→browser→refresh→relogin→restart, lalu retest 56 halaman. Catat status per item dan bukti sebelum mengubah status PASS.
4. ALFALAH tetap read-only. Backup/snapshot, audit trail, UUID dan versi deploy diperlukan untuk rekomendasi pemulihan; jangan reimport/reset nomor.
5. Sebelum keputusan release owner, buat backup+restore rehearsal snapshot representatif, uji upgrade/rollback, verifikasi runtime Render/Hostinger/Supabase aktual, object storage dan cutover/DR VPS. Push `main` dapat memicu Hostinger dan Render; jangan lakukan sampai izin eksplisit dan blocker P1 ditutup.

**Rekomendasi saat handover: NO-GO / BLOCKED.** Mandat ini mengizinkan pekerjaan lokal saja. Daftar keputusan owner dikumpulkan di `Remaining-Release-Blockers.md`.
