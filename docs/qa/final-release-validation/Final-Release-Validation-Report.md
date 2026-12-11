# Final Release Validation Report — Madrasaqu

**Tanggal:** 11 Desember 2026 WIB
**Branch:** `fix/first-customer-uat-corrective`
**Status keseluruhan:** **BLOCKED / NO-GO** untuk release pelanggan dan migrasi VPS. Tidak ada push, merge, deployment, migrasi atau mutasi production.

## Executive summary dan koreksi HEAD

HEAD saat mulai sesi ini adalah `df97544`. `7ad733a` adalah commit kode role atomik sebelumnya, lalu `df97544` menambahkan laporan corrective maintenance. Checkpoint final validation pertama `ba6d186` memperbaiki gate permission navigasi. Laporan lama telah dikoreksi agar urutan itu jelas. Setiap commit dokumentasi baru setelah laporan ini harus dibaca dari `git log`, bukan diasumsikan dari hash yang tertulis di sini. Perubahan owner/Antigravity modified/untracked tetap dipertahankan.

Perbaikan yang sudah terverifikasi lokal mencakup scope Teacher, storage ownership fail-closed, setting nonpublik, katalog 16 permission tanpa grant otomatis, query fees/exams sesuai schema, settings PostgreSQL, timeout sesi, counter copy perpustakaan, persistence beberapa repository, rollback/konkurensi penting, dan RPC RBAC 054–057. Sesi ini menutup mismatch navigasi 44 workspace domain terhadap `classes.view`/`users.view`, menambah gate tab langsung dan `HOST` configurable untuk proxy VPS. Browser akun terbatas menemukan refresh sesi gagal ketika `/locations` mengembalikan 403; daftar cabang kini opsional saat 403 tanpa mengabaikan kegagalan auth/network. Dasbor keuangan memuat metrik tanpa meminta daftar tahun ajaran bila izin itu tidak ada, dan menyembunyikan shortcut pembayaran yang tidak sah. Shortcut presensi/nilai pada dasbor utama juga memakai izin domain. Fitur, desain, sidebar flex push, Mode Demo dan adapter existing dipertahankan.

## Gate yang dijalankan

| Gate | Status | Bukti dan batas |
|---|---|---|
| Build/typecheck backend+frontend | PASS | `npm run build`; warning PostCSS dan bundle besar nonkritis. |
| Full automated backend | PASS | 322/322 tes, 28 suite pada kode terbaru. Percobaan sandbox awal gagal membuat socket `tsx` (`EPERM`), lalu rerun berizin lokal lulus. Sebagian memakai memory engine. |
| Frontend focused regression | PASS | 7/7, termasuk 2 gate permission navigasi; browser menguji ulang refresh sesi terbatas dan dasbor keuangan. |
| Clean migration PostgreSQL | PASS | 001–057 pada disposable lokal; 130 tabel, 156 permission. |
| Upgrade migration | PASS lokal, BLOCKED representatif | 056→057 dan tahapan sebelumnya lulus; snapshot production-like tidak tersedia. |
| Backup/restore | PASS lokal, BLOCKED production-like | Dump/restore dua putaran; 130 tabel/569 baris/437 FK/checksum sama, hash fiktif persis terjaga. Lihat `Backup-Restore-Verification.md`. |
| Security regression | PASS parsial, BLOCKED gate | Teacher PG HTTP assignment/cabang/direct ID/search, storage HTTP/mock, role RPC, katalog 0 missing; matriks role × route belum lengkap. |
| Workflow kritis | PASS parsial, BLOCKED gate | Tes API/PG dan suite lama pada domain terpilih; rantai API→PG→browser→refresh→relogin→restart per transaksi belum. |
| Browser | PASS parsial, BLOCKED gate operasional | Mode Demo membuka dasbor keuangan/ujian. Dua akun fiktif PG: `classes.view` saja hanya menampilkan kelas; `fees.read` saja membuka dasbor keuangan. Akun finance berhasil login, refresh dan memuat metrik tanpa 403 setelah perbaikan; shortcut Input SPP tersembunyi. Belum ada transaksi workflow atau retest 56 halaman. Backend loopback HOST/health/restart dua putaran lulus terpisah. |
| Provider staging Supabase | BLOCKED | Tidak ada lingkungan/provider terisolasi yang dapat dipakai; tidak diklaim lulus. |
| Load 10 sekolah | BLOCKED | Health PG lokal 200 request/10 klien bukan 10 tenant; sizing CPU/RAM/storage belum valid. |

## Disposition 14 kelompok audit

| ID | Status saat ini | Dasar |
|---|---|---|
| AUD-SEC-01 | BLOCKED | Teacher PG HTTP scope lulus; export/portal/multi-role/browser masih. |
| AUD-UI-01 | BLOCKED | Browser dua akun terbatas membuktikan gate sidebar; shortcut salah pada dasbor diperbaiki. Seluruh direct tab/role belum. |
| AUD-DATA-01 | BLOCKED | Counter/konkurensi lokal lulus; asal copy historis ALFALAH belum terbukti. |
| AUD-ACA-01 | BLOCKED | Offering/assignment prerequisite diketahui; histori ALFALAH belum. |
| AUD-SES-01 | BLOCKED | Timeout/fault/recovery lokal lulus; browser menemukan dan memperbaiki 403 daftar cabang pada refresh akun terbatas. Pemicu kasus pelanggan lain belum. |
| AUD-HIST-01 | BLOCKED | Perlu backup/audit trail/UUID read-only. |
| AUD-INV-01 | EXPECTED BEHAVIOR | SKU tanpa produk legal; dampak dan invariant bisnis menunggu owner. |
| AUD-CFG-01 | BLOCKED | Route/PG persistence baru lulus; nilai historis dan browser luas belum. |
| AUD-FEE-01 | BLOCKED | Enam projection PG lulus; transaksi workflow penuh belum. |
| AUD-SEC-02 | BLOCKED | Owner metadata/mock lulus; provider dan objek legacy belum. |
| AUD-SEC-03 | BLOCKED | Setting privat tersaring lokal; klasifikasi feature publik belum. |
| AUD-CFG-02 | BLOCKED | PG/RPC lulus; provider staging belum. |
| AUD-RBAC-01 | BLOCKED | 16 permission dan 0 grant otomatis lulus; matriks efektif 395 route belum. |
| AUD-EXM-01 | BLOCKED | Projection PG lulus; nilai/rapor E2E belum. |

Status keseluruhan tiap kelompok menuntut gate lengkap, meski subtes tertentu PASS. Matriks 36 pelanggan, 21 repository, 56 halaman dan multi-role ada pada dokumen terpisah di folder ini. Tidak ada klaim 100% coverage atau independent customer acceptance. `Customer-Findings-Retest-Matrix.md` mencatat CAT-13 PASS berdasarkan checkpoint pelanggan sebelumnya dan MQ-09 EXPECTED BEHAVIOR sebagai evidence ID; seluruh baris lain memiliki alasan BLOCKED/NOT TESTED.

## Persistence dan portabilitas

Adapter PostgreSQL langsung adalah jalur standar yang didahulukan saat `DATABASE_URL` valid. Adapter Supabase/PostgREST dan Supabase Storage tetap ada; penghapusan/refactor besar tidak dilakukan. Dokumentasi deployment 8 Desember menyebut `DATABASE_URL` ke pooler PostgreSQL Supabase pada Render, tetapi konfigurasi runtime production **sekarang** belum diverifikasi dashboard. PostgreSQL dapat di-dump/restore lokal tanpa dependency wajib Supabase pada data inti; portabilitas file belum siap karena object storage dan metadata legacy. Lingkungan VPS, Nginx, HTTPS, systemd, backup eksternal dan DR belum dieksekusi. Rencana rinci ada di `VPS-Migration-Readiness-Report.md`.

## Final recommendation, blocker dan keputusan owner

**NO-GO.** P1 keamanan, storage, persistence/provider, workflow, 56 halaman dan snapshot upgrade masih release blocker; lihat `Remaining-Release-Blockers.md`. `Non-Critical-Backlog.md` memisahkan optimasi yang tidak membenarkan penurunan gate. ALFALAH tetap read-only dan tidak boleh direimport atau disimpulkan hilang tanpa bukti; lihat `ALFALAH-Reconciliation-Report.md`.

Keputusan owner dikelompokkan sekali pada dokumen blocker: hak dokumen legacy/sharing, invariant SKU dan identifier, default historis, sasaran RPO/RTO/load, serta tindakan ALFALAH setelah kronologi terbukti. Antigravity mendapat urutan tes staging, migration, restore, keamanan, browser dan release dalam `Antigravity-Deployment-Handover.md`. Release hanya dapat dipertimbangkan setelah setiap blocker memiliki bukti PASS pada lingkungan representatif dan owner memberi izin tindakan production secara terpisah.
