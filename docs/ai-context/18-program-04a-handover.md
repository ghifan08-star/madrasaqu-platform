# Program 04A — Smart Data Import, checkpoint lokal

Tanggal: 9 Desember 2026. Branch `codex/smart-onboarding-data-management` dari `main` `2718cc3`. Tidak ada push, merge, deploy, atau penggunaan database production. Perubahan dan dokumen lokal lama milik owner/Antigravity tetap dipertahankan dan tidak masuk checkpoint 04A.

## Implementasi

- CRUD siswa existing (`people.service.ts` dan `/people/students`), permission `users.create`, isolasi tenant, konteks cabang, dan Mode Demo dipertahankan. Tidak ditemukan workflow import siswa existing; upload dokumen existing tidak dipakai untuk spreadsheet.
- Parser CSV dan XLSX, alias header deterministik, pemetaan manual, validasi backend, preview per baris, konfirmasi, dan hasil per baris ditambahkan pada jalur siswa. API baru: `GET /people/students/import/template`, `POST /parse`, `/preview`, `/execute` (semua di bawah `/api/v1`, memerlukan `users.create`).
- Kolom pilot: Nomor Induk, Nama Depan, Nama Belakang, Cabang, Tahun Ajaran, Kelas, Rombel, Email, Telepon, Tanggal Masuk. Kolom wajib: Nomor Induk, Nama Depan, Cabang, Tahun Ajaran, Kelas, Rombel. Header berbeda dapat dipetakan ulang.
- Backend menggunakan school dari token, bukan file. Cabang, sesi, kelas, rombel dan kombinasi aktif harus sudah ada pada sekolah tersebut. Eksekusi memvalidasi ulang. Baris tidak valid dilewati; baris valid disimpan satu per satu dan hasilnya dilaporkan. Tidak menimpa record lama.
- Konfirmasi secara eksplisit menyetujui penempatan akademik pada relasi cabang/sesi/kelas/rombel yang sudah ada. Tidak dibuat akun/kredensial, password, tagihan, kelas, atau rombel baru. Pada jalur memory, `createStudent` existing dipakai lalu enrollment existing dibuat dalam transaksi memory; pada PostgreSQL/Supabase, fungsi SQL `student_master_import_atomic` membuat identitas, role siswa, profil, enrollment, dan audit dalam satu transaksi. Satu kegagalan membatalkan seluruh perubahan baris tersebut. Retry memakai Nomor Induk sebagai penghalang duplikasi; kunci advisory PostgreSQL menutup race per nomor induk. Batch tidak all-or-nothing: baris yang berhasil tetap tersimpan jika baris berikutnya gagal.
- Mode Demo memakai parsing di browser dan data simulasi lokal. Ia tidak memanggil endpoint import production. Validasi demo meniru pemeriksaan inti; validasi otoritatif tetap backend pada mode non-demo.
- Parser memakai `read-excel-file` (`fflate`) karena audit dependency `exceljs` menunjukkan advisory high pada rantai `unzipper`. Build memisahkan parser browser ke chunk dinamis sekitar 46 KB. Dependensi audit lain pada proyek masih ada dan di luar scope 04A.

## Batas dan keamanan

- File CSV/XLSX maksimal **256 KB**; XLSX harus satu sheet dengan total isi ZIP terdekrompresi maksimal **2 MB**, maksimal **100 entri ZIP**. Batch maksimal **100 baris**, **30 kolom**, **200 karakter per sel**. File diproses di memori, tidak disimpan permanen pada filesystem hosting. Batas request JSON import 400 KB; endpoint lain tetap memakai batas existing.
- Header kosong/ganda, UTF-8/CSV rusak, tanda tangan XLSX salah, ZIP berlebihan, dan file terlalu besar ditolak. Preview dan eksekusi tetap memerlukan permission. Scope `ONE_LOCATION`/`SELECTED_LOCATIONS` dievaluasi per cabang pada setiap baris. Data sekolah lain tidak dapat menjadi target relasi.
- Migration additive `036_student_master_import_atomic.sql` harus diterapkan pada environment target sebelum route eksekusi cloud dipakai. Migration 001–035 tidak diubah. Fungsi `SECURITY INVOKER`; `EXECUTE` hanya diberikan pada `service_role` bila ada. Belum diterapkan/diuji pada Supabase atau production; deployment Program 04 menunggu Antigravity.

## Verifikasi

- `npm run build`: backend TypeScript dan frontend Vite lulus.
- `npm run test:backend`: 296/296 lulus setelah implementasi awal; parser pengganti dan pembatasan final diuji ulang dengan 5/5 targeted tests.
- PostgreSQL 17 lokal terisolasi (`127.0.0.1:55432/madrasaqu_rbac_test`): migration 036 diterapkan, integrasi 1/1 lulus untuk valid, retry, relasi lintas tenant, tanpa akun, enrollment existing, dan rollback gagal. Bukan bukti Supabase production.
- Browser lokal Mode Demo: Data Induk Siswa → Import Siswa → CSV fiktif → pemetaan otomatis → preview 1 valid → konfirmasi → hasil 1 berhasil, 0 gagal. Screenshot preview dan hasil diambil saat QA. Fixture XLSX fiktif juga diuji melalui parser backend.
- `git diff --check` lulus sebelum handover. Belum diuji browser dengan akun non-demo berizin karena tidak ada kredensial staging untuk itu.

## Lanjutan 04B

Ekstrak konfigurasi field/alias dan kontrak preview menjadi adapter per modul saat guru/kelas/mapel ditambahkan. Pertahankan parsing dan langkah wizard yang sama; tambah bulk input/edit hanya dengan keputusan overwrite/konflik eksplisit. Uji Supabase staging setelah migration 036, lalu QA akun sekolah dan cabang nyata sebelum release Program 04 gabungan.
