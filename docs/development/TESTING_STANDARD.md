# Standar pengujian data operasional

Sejak Program 04, alur pengelolaan data harus diuji dengan akun operasional **non-Demo** melalui backend lokal dan PostgreSQL lokal terisolasi. Semua sekolah dan akun saat ini fiktif. Mode Demo hanya menguji UI/UX dan simulasi; hasil Demo bukan bukti penyimpanan database. Database production tidak boleh diakses atau diubah untuk QA.

1. Pakai database lokal khusus QA, fixture fiktif, dan pertahankan data existing. Terapkan migrasi yang dibutuhkan pada database lokal tersebut. Jangan membaca atau menampilkan kredensial dalam log/screenshot.
2. Login akun operasional di browser lokal. Uji input/import/edit termasuk mapping, preview, konfirmasi, error per baris, retry, permission, tenant/cabang, dan konflik versi.
3. Buktikan hasil pada empat lapis yang dibedakan jelas: tampilan browser, response HTTP/API, baris PostgreSQL, dan simulasi Demo. Refresh serta login ulang sebelum menyatakan persistence lulus.
4. Jalankan tes terarah, `npm run test:backend`, dan `npm run build`. Laporkan angka lulus, batas yang tidak diuji, serta isu yang masih menghalangi release. Uji kapasitas lokal bukan klaim kapasitas hosting.

Program 04 menyediakan `packages/backend/tests/setup-local-04c.ts` dan `qa-04c-http.ts`. Keduanya menolak URL selain `127.0.0.1:55432/madrasaqu_04b_test`; password QA acak ditulis ke file sementara dengan mode 0600 dan tidak dicetak. Jalankan hanya dengan server lokal berkonfigurasi `NODE_ENV=test`, `MADRASAQU_LOCAL_PG_TEST=1`, dan database QA tersebut.
