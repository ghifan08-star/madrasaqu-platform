# Checkpoint 67 — retest fungsional lokal

Tanggal 12 Desember 2026. Branch `fix/first-customer-uat-corrective`. Semua mutasi hanya pada PostgreSQL disposable `127.0.0.1:55439/madrasaqu_corrective_057_clean`; tidak ada tindakan production, push, merge, atau deployment.

## Bukti baru sejak `3b4d894`

- Master data/akademik: `release-master-academic-lifecycle-http.ts` dan `release-timetable-remaining-http.ts` lulus untuk lifecycle master, preview batas waktu, versi jadwal, PostgreSQL readback, Student dan tenant asing.
- Keuangan: `release-fee-master-report-remaining-http.ts` lulus untuk tarif/struktur, filter, lima proyeksi laporan, kuitansi direct ID, dan role/tenant negatif.
- Ujian/rapor: `release-exam-report-remaining-http.ts` dan `release-exam-recalculate-http.ts` lulus untuk hasil terbit, rapor, analitik, nilai DRAFT 60→90, PostgreSQL readback dan role/tenant negatif.
- Komunikasi/transport: `release-communication-remaining-http.ts`, `release-transport-remaining-http.ts` dan `release-transport-route-branch-http.ts` lulus. Dua bug operasional halte (route reorder dan nomor urut archived) serta kebocoran direct route ID lintas cabang diperbaiki pada source dan dites ulang.
- Inventaris/aset: `release-purchase-order-receive-http.ts` lulus untuk PO receive dua unit, retry idempotent tanpa stok ganda, PostgreSQL readback, Student/tenant negatif; `release-asset-master-remaining-http.ts` lulus untuk kategori/subkategori create/update/filter/archive dan isolasi.
- Perpustakaan: `release-library-lost-dispose-http.ts` lulus untuk LOST, biaya dan denda Rp20.000, disposal, pelunasan, PostgreSQL readback serta role/tenant negatif.
- RBAC: `release-rbac-scope-direct-id-http.ts` semula FAIL karena `GET /roles/user-scopes/:userId` mengembalikan 200 untuk target tenant lain. Guard target tenant kini memberi 404 dua arah, 200 untuk tenant sah, Student 403.
- Gate regresi setelah perbaikan: `npm run build` PASS; `npm run test:backend` 325/325 PASS; tes frontend 8/8 PASS. Semua hasil API/PG adalah tes teknis lokal, bukan penerimaan pelanggan.

## Batas saat checkpoint

Matriks 56 halaman tetap worklist tetap dan mencatat 55 PARTIAL, 1 BLOCKED GPS opsional. Bukti operasi baru tercatat pada matriks; jangan menaikkan halaman menjadi PASS hanya karena API/PG lulus jika form/cetak/ekspor/variasi yang memang tersedia belum diuji. Tab browser lokal dibuka tetapi hanya mencapai formulir login dan ditutup; sesi browser non-Demo sebelumnya yang ada di matriks tetap menjadi bukti browser lama. Fixture login tersimpan di `/private/tmp` mode 0600; jangan memasukkan nilainya ke Git, dokumentasi, atau ZIP.

Lanjutkan hanya sisa operasi pada tabel worklist halaman, khususnya form browser dan direct URL/export yang belum memiliki bukti. Periksa kontrak API existing sebelum menganggap pembayaran/retur POS atau penggantian eksemplar tertaut sebagai fitur tersedia. Koreksi FK production, Storage utama, migration, dan deployment diserahkan kepada Antigravity sesuai keputusan owner setelah pekerjaan lokal selesai; tidak ada izin tindakan production pada checkpoint ini.
