# Handover — Lokalisasi Indonesia dan Identitas Produk

Tanggal: 10 Desember 2026. Baseline `f3c4896` pada branch lokal `fix/first-customer-uat-corrective`, sesudah corrective UAT `21535ff` dan handover/migrasi permission `f3c4896`. Tidak ada push, merge, deployment, atau akses database production. Semua file owner yang telah modified/untracked sebelum pekerjaan ini dibiarkan tetap ada dan tidak ikut commit.

## Checkpoint lokal

| Commit | Pekerjaan |
| --- | --- |
| `0048988` | Contoh/placeholder Indonesia, teks tampilan umum, formatter Rupiah, identitas fallback rapor, tes currency/date awal. |
| `e3da8de` | Formatter tanggal kalender Indonesia dan tampilan UAT. |
| `5a20488` | Teks modul orang, penerimaan, dan peran. |
| `7265ba9` | Teks akademik, kehadiran, ujian, biaya, komunikasi. |
| `5cf580d` | Teks aset, inventaris, perpustakaan, transportasi, jadwal. |
| `44ee9bd` | Teks label sisa pada form, profil, tab kerja, dan modul. |
| `f120430` | Standar, glosarium, register audit, matriks cakupan, dan handover. |
| `a605277` | Teks profil pengguna, fallback tampilan, dan batas tab kerja. |
| `88ad90a` | Perbaikan kecil nama produk pada header 320 px dan ekspektasi teks tes dialog tab. |
| `77d5e0c` | Hasil QA akhir dan pembaruan matriks cakupan. |
| `94c3df5` | Dua label pendaftaran siswa yang tertinggal dari batch terjemahan. |

Daftar 121 file yang berubah tersedia pada `docs/product/LOCALIZATION_CHANGED_FILES.md`; sebelum dokumentasi akhir terdapat 116 file source/test berubah (2.495 baris tambah, 2.324 baris hapus), lalu komponen profil/tab kerja dan header diperhalus. `git diff --name-only f3c4896..HEAD` tetap daftar otoritatif. Perubahan tampilan adalah penggantian teks statis terarah, bukan perubahan struktur kartu/sidebar/animasi.

## Cakupan dan hasil

Inventaris source saat ini: 26 folder domain modul, 115 file TSX tampilan modul, 20 komponen TSX, 22 file route backend. Pencarian AST menandai 4.815 kemunculan literal JSX, 3.427 teks unik, dan 382 atribut placeholder. Ini adalah jumlah yang diperiksa secara statis, bukan jumlah temuan. Matriks per domain ada di `docs/product/LOCALIZATION_COVERAGE_MATRIX.md`. Register memiliki 15 kelompok temuan: 5 fixed/sebagian fixed, 5 perlu keputusan owner, 2 audited protected, 2 belum teruji menyeluruh, 1 diblokir untuk scope lokalisasi.

Contoh sebelum → sesudah: `Enroll New Student` → `Daftarkan Siswa Baru`; `First Name` → `Nama Depan`; `Loading Inventory Intelligence...` → `Memuat ringkasan persediaan...`; `₹`/`en-IN` yang menempel pada sekolah ber-currency IDR → `Rp`/`id-ID` **pada tampilan saja**; tanggal kalender `2026-12-10` → `10/12/2026` tanpa bergeser hari. Mata uang sekolah yang disimpan sebagai INR atau USD tetap ditampilkan sesuai currency tersimpan. Beberapa label role masih berasal dari nilai backend seperti `School Director`; jangan mengubah identifier role tanpa mapping presentasi teruji.

Backend berubah hanya pada fallback identitas/kontak untuk tampilan rapor di `packages/backend/src/services/exams.service.ts`: contoh Delhi diganti nama produk dan kontak kosong bila tidak tersedia. Tidak ada endpoint, schema, migrasi, role grant, query tenant, RBAC, entitlement, branch scope, perhitungan pembayaran, atau aturan bisnis yang diubah untuk lokalisasi. Migrasi resmi terakhir tetap **046**; migrasi historis tidak diubah. Jalur PostgreSQL UAT yang telah diperbaiki oleh Antigravity dipertahankan.

## Verifikasi aktual

| Pemeriksaan | Hasil | Batas bukti |
| --- | --- | --- |
| `npm run build` | Lulus: backend `tsc`, frontend `tsc`/Vite/service worker stamp. | Peringatan PostCSS `from` dan bundel >500 kB tetap ada. |
| `npm run test:backend` | Perintah `tsx` bawaan gagal membuka IPC di sandbox (`EPERM`); suite yang sama dijalankan sebagai `NODE_ENV=test node --import tsx --test packages/backend/tests/**/*.test.ts` di lingkungan lokal dengan socket loopback diizinkan: **310/310 lulus, 28 suite** setelah tes label dialog diperbarui. | Bukan benchmark kapasitas production. |
| Tes format frontend | `packages/frontend/tests/localization.test.ts`: **4/4** lulus di `Asia/Jakarta` dan `America/Los_Angeles`. | Meliputi IDR, currency asing, metadata IDR legacy, tanggal kalender; belum semua timestamp. |
| PostgreSQL lokal terisolasi | Migrasi resmi 001–046 sudah tersedia pada database lokal port 55435. `uat-permission-catalog.integration.ts`: **3/3 lulus**, termasuk katalog tanpa default grant, penolakan lintas tenant dan cabang. | Test menulis hanya fixture lokal; tidak menguji Supabase production. |
| Import/export | Full regression lulus tes template XLSX dua sheet, CSV/XLSX siswa, alias header, preview, batas file, import, dan penolakan tanpa permission. | Render visual template ekspor lain belum ditinjau satu per satu. |
| Browser non-Demo | Backend/PG lokal; login direktur dan guru fiktif, dashboard, tab kerja, Data Induk Siswa, modal pendaftaran, dan Global Search/Command Palette terlihat. Setelah perubahan, modal menampilkan label dan placeholder Indonesia. Role guru memiliki navigasi lebih sempit. Header 320 px diperiksa sebelum/sesudah perbaikan kecil; 390 px dan desktop diinspeksi secara representatif. | Belum seluruh role, alur simpan/refresh/login ulang, PDF, atau PWA perangkat fisik; inspeksi viewport tidak setara QA seluruh halaman. |
| Mode Demo | Tampilan awal Demo diamati sebelum pemeriksaan non-Demo. | Demo bukan bukti persistence. |

Screenshot representatif sebelum dan sesudah ditampilkan inline pada sesi pengembangan (form pendaftaran sebelum/selepas, dashboard guru, dan header 320 px sebelum/selepas). Screenshot belum disimpan sebagai file QA; jangan klaim terdapat artefak file. Screenshot tidak memuat password/token. Browser setelah perubahan juga memperlihatkan `Indian` dan `General` sebagai **nilai awal yang tersimpan bila form disubmit**; keduanya sengaja tidak diubah.

## Kebijakan yang memerlukan keputusan owner

1. Default pembuatan sekolah pada `schools.routes.ts` masih `India`, `Asia/Kolkata`, `en-IN`, 12h, dan 2 desimal walau IDR. Rekomendasi: tetapkan default Indonesia untuk **sekolah baru** melalui perubahan provisioning terpisah dan tes kompatibilitas sekolah existing. Jangan backfill otomatis.
2. Form siswa/PPDB mengisi `Indian`; form siswa juga memiliki `General`, `Class 10`, `2025-2026`, dan domain email contoh yang bisa menjadi data persisten. Rekomendasi: definisikan default/opsi yang sah, kemudian ubah dengan tes simpan dan data historis. Jangan mengganti placeholder saja.
3. GST pada kepala biaya adalah tax logic, skala CBSE pada struktur ujian adalah pilihan penilaian, dan penjadwalan komunikasi memakai `Asia/Kolkata`. Rekomendasi: putuskan kebijakan pajak, skala nilai, dan zona waktu per sekolah sebelum perubahan.
4. Default role permission `fees.heads.create`, `communication.create`, `exams.create`, dan `attendance.*` dari handover UAT tetap memerlukan keputusan owner. Migrasi 046 hanya menambah katalog `users.manage_login` dan `library.*` tanpa grant otomatis.

Detail dan lokasi file: `docs/product/LOCALIZATION_AUDIT_REGISTER.md`. Data ALFALAH, termasuk kebutuhan rekonsiliasi `ALF-PST` `school_id_code` dan enrollment, tetap dilindungi; lihat `docs/ai-context/26-uat-handover-and-localization-baseline.md`. Tidak ada reset, import ulang, backfill, atau transaksi baru pada ALFALAH.

## Risiko residual dan release gate

Audit source telah mencakup seluruh domain modul, tetapi tampilan bercabang, string dinamis, pesan backend yang diteruskan, seluruh template ekspor/PDF, dan kombinasi role belum sepenuhnya diverifikasi di browser. Berkas seed/migrasi masih memuat contoh India yang dapat muncul pada fixture lama. Timestamp memerlukan kebijakan zona waktu sekolah. Screenshot QA belum tersedia sebagai file. Karena itu statusnya **siap untuk integration review, belum siap deploy**.

Antigravity atau agent release yang ditunjuk owner perlu meninjau diff UAT dan lokalisasi, menjalankan migration 046 sesuai runbook, memperoleh keputusan default role, membuat backup terenkripsi, merekonsiliasi ALFALAH secara read-only lebih dahulu, memastikan jalur PostgreSQL Render, mengulang QA browser non-Demo multi-role dan full regression pada commit release, menyiapkan urutan Supabase/Render/Hostinger yang terkoordinasi, melakukan production smoke test dengan akun fiktif, dan Independent Customer Retest. Laksanakan hanya atas instruksi release berikutnya. Pertahankan catatan restore penuh Supabase Vault, FK historis, kapasitas Render Free, mitigasi kredensial, dan PWA perangkat fisik dari handover 04–06.

Tidak ada environment variable baru, biaya provider baru, integrasi vendor baru, atau perubahan kapasitas yang dapat disimpulkan dari fixture lokal. Rollback kode dapat memakai checkpoint commit; rollback schema tidak diperlukan untuk lokalisasi karena tidak ada migrasi baru. Jangan mengubah atau menghapus data sekolah sebagai langkah rollback.
