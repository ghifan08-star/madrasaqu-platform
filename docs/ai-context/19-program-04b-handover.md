# Program 04B — Smart Import Expansion & Bulk Data Management

Tanggal: 9 Desember 2026. Branch `codex/smart-onboarding-data-management`, melanjutkan `f3e8fad`. Implementasi lokal saja; tidak ada push, merge, deploy, akses database production, atau perubahan pada dokumentasi lokal owner/Antigravity yang belum di-commit. Program 04 dirilis sekali setelah 04C dan integration review Antigravity.

## Fitur dan alur

- Engine 04A (`student-import.service.ts`) tetap menangani CSV/XLSX dan kini menyediakan parser, limit, dan pemetaan alias yang dapat dikonfigurasi per modul. Import siswa 04A tetap tersedia. Parser tidak mewajibkan template Madrasaqu.
- Import baru: guru/pegawai (`users.create`), kelas (`classes.manage`), rombel (`sections.manage`), mapel (`subjects.manage`). Wizard pada tiap modul mengikuti Upload → Pemetaan otomatis/manual → Validasi & Preview → Konfirmasi → Hasil. Baris salah ditandai dan dilewati; setiap baris berhasil adalah unit transaksi tersendiri. Retry kode yang sama gagal tanpa membuat duplikat.
- Template XLSX langsung tersedia untuk kelima modul. Sheet `Data` hanya berisi header tanpa contoh, sheet `Petunjuk` memuat status wajib/opsional, petunjuk, contoh fiktif, dan referensi pilihan aktif bila relevan. Referensi cabang mengikuti scope pengguna; contoh pada `Petunjuk` tidak ikut terimpor. Jalur CSV template siswa lama tetap tersedia.
- Guru/pegawai hanya membuat identitas, profil, role default, dan assignment cabang yang dipilih. Tidak dibuat login, password, tagihan, atau transaksi. Kelas/rombel/mapel hanya membuat master record. Relasi akademik siswa 04A tetap membutuhkan kombinasi yang telah aktif.
- Bulk siswa dan guru/pegawai memiliki tabel create/update, tambah baris, paste tabular Excel, validasi per baris, preview, konfirmasi, dan hasil. Create memakai engine import yang sama. Update terbatas pada nama depan, nama belakang, telepon; identifier stabil adalah Nomor Induk/Kode Pegawai. Nilai lama dan baru ditampilkan sebelum simpan. `updated_at` dari preview dipakai sebagai compare-and-swap sehingga perubahan bersamaan atau retry ditolak. Tidak ada overwrite otomatis atau bulk delete.
- `Mode Demo` mengerjakan parse/preview dan simulasi hasil di browser, tanpa menulis database production. Simulasi import guru/kelas/rombel/mapel dan bulk tidak mempertahankan record simulasi sesudah hasil; label UI menyatakan simulasi. Mode non-demo selalu memvalidasi ulang permission, tenant, scope, dan data di backend saat eksekusi.

## Batas dan integritas

- Batas yang dikodekan: **5 MB/file**, **2.000 baris**, **60 kolom**, **2.000 karakter/sel** sebagai pagar parser; tiap field tetap dibatasi lagi oleh aturan bisnis pada preview/eksekusi. Request JSON import 7 MB. Arsip XLSX maksimal 150 entri, satu entri terurai maksimal 10 MB, total terurai 16 MB, maksimal empat sheet; parser hanya membaca sheet pertama. ZIP terenkripsi, metode kompresi tidak dikenal, ZIP64, traversal path, dan rasio kompresi tidak wajar ditolak. Tidak ada penyimpanan file permanen.
- Browser mengirim preview per 50 baris dan execute per 25 baris secara berurutan. Backend mengeksekusi unit data per baris dan validasi/eksekusi internal per 50. Hanya satu parse file berjalan per proses. Satu baris gagal di-rollback sendiri; baris lain tetap berhasil dan hasil per baris dilaporkan. Kode unik, advisory lock, dan CAS mencegah retry/duplikasi. Proses parsial yang terputus dapat diulang; baris yang sudah tersimpan akan dilaporkan sebagai existing, bukan ditimpa.
- Benchmark lokal (`capacity-04b.bench.ts`): CSV 4.800.229 byte, 2.000 × 60, 149 ms, RSS 247 MB; XLSX 420.082 byte dengan isi 2.000 × 60, 210 ms, RSS 169 MB pada proses terpisah. HTTP lokal (`capacity-http-04b.bench.ts`): CSV yang sama diterima endpoint, 240 ms, RSS 302 MB. Angka ini bergantung pada mesin uji dan tidak membuktikan headroom atau concurrency Render Free; uji staging dan pemantauan RAM diperlukan sebelum klaim kapasitas production.

## Database dan keamanan

- Migrasi additive **037** menambah fungsi atomik `smart_master_import_atomic` untuk guru/pegawai, kelas, rombel, mapel; **038** menambah fungsi CAS `smart_people_bulk_update_atomic` untuk siswa/guru. Migrasi 001–036 tidak diubah. Keduanya `SECURITY INVOKER`, `EXECUTE` dicabut dari `PUBLIC`, dan hanya diberikan ke `service_role` bila ada. Endpoint menerapkan dynamic RBAC, tenant isolation, serta scope cabang. Tidak ada tabel baru, Redis, worker, atau layanan berbayar.
- Migrasi **036, 037, 038 belum diterapkan di Supabase production**. Eksekusi cloud memerlukan migrasi tersebut terlebih dahulu pada environment target. Tidak ada pengujian Supabase staging/production dalam batch ini.
- Risiko tersisa: tes browser memakai Mode Demo, sehingga UI dengan akun nyata dan Supabase RPC belum diverifikasi; throughput 2.000 baris pada hosting nyata belum terukur; template akademik tidak membuat atau memilih relasi class-section. Ini tetap tugas integration review Program 04 sebelum release.

## Verifikasi

- Targeted backend 11/11: siswa 04A, empat modul baru, template XLSX, alias/manual mapping, data wajib/duplikat, relasi lintas tenant, 401/403, retry, file berlebih, bulk siswa/guru dan CAS. Tes kapasitas parser/HTTP terpisah lulus. Fixture CSV/XLSX fiktif dipakai.
- `npm run test:backend` dan `npm run build` lulus pada checkpoint final (lihat laporan commit). `git diff --check` lulus.
- PostgreSQL 17 lokal database baru `madrasaqu_04b_test`: migrasi 001–038 diterapkan; fungsi 037/038 diuji dalam transaksi `BEGIN`/`ROLLBACK` untuk empat create, tanpa credentials, CAS, duplikat, lintas tenant. Database production tidak disentuh. Database uji lama tidak memiliki kepemilikan schema yang cukup sehingga pengujian dipindahkan ke database baru; tidak ada migrasi parsial yang diterapkan pada database lama.
- Browser lokal Mode Demo: siswa XLSX → mapping otomatis → preview error per baris; guru CSV → mapping otomatis → preview 1 valid/1 invalid → konfirmasi → hasil 1 berhasil/1 gagal; bulk guru → edit identifier existing → preview nilai lama/baru → hasil simulasi. Screenshot:
  - [Upload siswa](../qa/04b/student-import-upload.jpg), [mapping siswa](../qa/04b/student-import-mapping.jpg), [preview salah siswa](../qa/04b/student-import-invalid-preview.jpg).
  - [Upload guru](../qa/04b/staff-import-upload.jpg), [preview guru](../qa/04b/staff-import-preview.jpg), [hasil guru](../qa/04b/staff-import-result.jpg).
  - [Tabel bulk guru](../qa/04b/staff-bulk-grid.jpg), [preview update bulk](../qa/04b/staff-bulk-update-preview.jpg).

## Lanjutan 04C

Bangun School Setup Wizard memakai master cabang, tahun ajaran, kelas/rombel, mapel, dan staf yang sekarang dapat diimpor. Integration review Program 04 perlu menguji migrasi 036–038, RPC service role, RLS/permission, browser non-demo, serta kapasitas RAM pada staging sebelum Antigravity merilis seluruh Program 04 sekali.
