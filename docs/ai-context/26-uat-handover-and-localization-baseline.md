# Handover UAT prasyarat dan baseline lokalisasi Indonesia

**10 Desember 2026 · branch lokal `fix/first-customer-uat-corrective` · belum push/deploy.** Review dimulai dari `21535ff` (Antigravity) di atas `main/origin/main` `fb010e5`. Seluruh perubahan owner yang sudah ada, termasuk untracked, dipertahankan. Tidak ada akses atau mutasi database production, reset tenant, impor ulang, penghapusan data, atau transaksi baru untuk ALFALAH. Dokumen ini melanjutkan [handover UAT Antigravity](25-first-customer-uat-corrective-maintenance.md), tanpa mengubah bukti historisnya.

## Review terarah commit Antigravity

`21535ff` berisi 40 file (7.163 insertions, 314 deletions): repository PostgreSQL, service dan layar pada MQ-01–MQ-17, satu helper update bersyarat tenant pada database client, serta handover. Tidak ditemukan perubahan migration 001–045, deployment, paket dependency, atau area produk baru. Jalur PG yang ditinjau memakai filter `school_id` dan, untuk roster/penempatan, `location_id`/sesi; operasi utama pada `DATABASE_URL` langsung kembali dari cabang PostgreSQL dan tidak beralih ke memori setelah galat query. Perubahan UI mengikuti alur UAT; tidak ada perubahan identitas visual atau arsitektur workspace. `git diff --check fb010e5..21535ff` hanya menandai dua Markdown line break pada handover 25.

Review tambahan menemukan dua input yang perlu validasi batas lebih ketat sebelum/ketika menulis: relasi wali–siswa dapat menerima ID pengguna tenant lain, dan pemilihan cabang asing pada pembuatan akses login dapat menghasilkan credential dengan school/cabang berbeda. Checkpoint `09dc72e` menolak relasi lintas tenant di PostgreSQL dan adapter Supabase, serta memvalidasi cabang saat provisioning siswa, staf, wali, dan pengguna universal. Validasi awal pada alur people mencegah sebagian penulisan parsial untuk input cabang/relasi yang salah. Checkpoint `28c3c3d` menghapus password default implisit pada pembuatan login; password eksplisit minimal enam karakter kini diperlukan. Jalur role, permission, entitlement dan cabang existing tetap berlaku; tidak ada bypass platform berdasarkan nama role.

**Batas review:** deployment terakhir yang terdokumentasi memakai `DATABASE_URL`/`PostgresDatabaseClient`; konfigurasi live Render tidak diperiksa dalam sesi ini. Adapter Supabase-only di beberapa repository UAT masih memiliki fallback memori historis setelah kegagalan PostgREST (contoh admissions, communication, attendance); jalur alternatif itu belum dinyatakan siap production dan perlu fail-closed review tersendiri sebelum digunakan. Respons kosong pada beberapa fetch frontend dapat menyamarkan galat sebagai empty state; QA integrasi sebaiknya mengamati HTTP dan database, bukan UI saja. Tidak ada refactor menyeluruh adapter dalam pekerjaan persiapan ini.

## Migrasi permission 046 dan kebijakan grant

`046_uat_permission_catalog.sql` hanya menambah katalog `users.manage_login` serta 10 kode `library.*` yang sudah ada di `seed.ts` dan dipakai route existing. UUID, nama, deskripsi dan default scope `ALL_LOCATIONS` mengikuti katalog in-memory. Migrasi tidak mengubah role, `role_permissions`, tabel, function, grant SQL, ataupun migration historis. `ON CONFLICT (code) DO NOTHING` menjaga data existing. Tabel `permissions` tetap mengikuti ACL backend-only migration 035; tidak ada objek baru untuk `anon`/`authenticated`.

Runner resmi `npm run db:migrate` diterapkan pada PostgreSQL 17 lokal kosong `127.0.0.1:55435/madrasaqu_uat_handover_46`: **46/46 berhasil** tanpa INSERT permission manual. Ulang runner: **0 applied, 46 skipped**. Query lokal: 11 kode baru ada, **0 grant** pada template role, dan `fees.heads.create`, `communication.create`, `exams.create`, lima kode `attendance.*` existing juga **0 grant**. `SCHOOL_ADMIN` dan `SCHOOL_DIRECTOR` sudah memiliki `roles.manage`, `users.create`, `users.assign_roles` dari migration 003. Integration test membuktikan admin sekolah dapat membuat role operasional scoped dengan `users.manage_login` dari katalog resmi, tanpa grant template otomatis. Jalur `POST /users` existing dapat membuat akun baru dengan login/password eksplisit melalui `users.create`; aktivasi/reset login akun existing lewat `users.manage_login` perlu role operasional yang diberi izin secara sadar.

**Rekomendasi keputusan owner sebelum UAT pelanggan pertama:**

| Permission | Rekomendasi least privilege | Keputusan yang diperlukan |
|---|---|---|
| `users.manage_login` | Role operator akun/TU khusus, scope sekolah/cabang sesuai tugas; jangan grant ke semua admin cabang. | Apakah `SCHOOL_ADMIN` dan/atau `SCHOOL_DIRECTOR` mendapat grant default untuk aktivasi/reset akun existing. |
| `library.*` | Role Pustakawan: view/manage dipisah sesuai tugas, scope cabang; jangan mengikuti grant luas Demo secara otomatis. | Tentukan template default atau assignment sekolah per tenant. |
| `fees.heads.create` | Bendahara/penanggung jawab struktur biaya, scope seluruh cabang bila kepala biaya sekolah berlaku lintas cabang. | Role pemilik dan approval perubahan kepala biaya. |
| `communication.create` | Admin komunikasi/TU atau pimpinan yang ditunjuk; `create` terpisah dari publish. | Role default dan pemisahan draft/publikasi. |
| `exams.create` | Operator akademik/ujian yang ditunjuk, bukan seluruh guru. | Role default dan cakupan cabang/sesi. |
| `attendance.*` | Read dan update dipisah; update siswa hanya guru/operasional dengan scope kelas/cabang yang diuji, update staf untuk petugas presensi. | Matriks role × aksi × cabang/kelas; jangan grant blanket. |

Tidak ada grant default substantif yang diterapkan. `roles.manage` existing memberi admin sekolah jalur konfigurasi role custom; review otoritas assignment dan audit tetap diperlukan sebelum distribusi ke pelanggan nyata.

## ALFALAH: rekonsiliasi read-only

Snapshot lokal read-only Antigravity `/tmp/alfalah_ro_snapshot.json` menunjukkan 144 profil siswa, `ALF-PST.school_id_code = null`, dan respons API enrollment kosong **sebelum** backend perbaikan dirilis. Respons itu bukan bukti tabel enrollment production kosong. Fallback `school.school_code` yang sudah ada membuat backfill `school_id_code` **tidak menjadi prasyarat fungsi login**; backfill untuk konsistensi hanya diputuskan setelah rekonsiliasi dan backup, dengan persetujuan owner.

Template [query rekonsiliasi read-only](../qa/uat-alfalah-reconciliation-readonly.sql) menampilkan kode cabang, jumlah profil, NIS, user/profile ID, rombel data induk versus enrollment sesi aktif, cabang, status, ketidaksesuaian dan duplikasi aktif. Sintaksnya lulus di PostgreSQL QA lokal; **belum dijalankan pada production**. Untuk 48 penempatan yang dilaporkan reviewer, cocokkan daftar NIS sumber laporan dengan output query setelah backend baru diverifikasi. Simpan hasil secara terbatas karena memuat identitas siswa. Jangan mengisi enrollment otomatis, mengulang impor, atau mengubah transaksi historis. Rencana koreksi per baris baru disusun dari bukti query dan disetujui owner; seluruh data simulasi pelanggan pertama tetap dipertahankan.

## Verifikasi dan release gate

- `npm run build` **lulus** backend/frontend; peringatan PostCSS dan bundle besar existing tetap ada.
- `npm run test:backend` **310/310 lulus**, 28 suite. Percobaan sandbox ditolak IPC pipe `EPERM` sebelum test; rerun resmi di luar sandbox lulus.
- `uat-permission-catalog.integration.ts` **3/3 lulus** pada DB QA lokal: katalog/grant nol, role sekolah scoped, penolakan relasi wali lintas tenant, penolakan cabang asing dan password kosong saat provisioning. Tes menggunakan guard hostname/port/nama DB; tidak memakai secret production.
- Query rekonsiliasi SQL **lulus sintaks** pada fixture lokal dengan transaksi read-only dan output disembunyikan. ACL katalog existing terbaca hanya owner DB di cluster QA; tidak ada grant PUBLIC pada tabel `permissions`. Supabase staging/RLS efektif production, browser UAT ulang setelah checkpoint, dan konfigurasi Render live **belum diverifikasi**.

Sebelum release: Antigravity review checkpoint `09dc72e` dan `28c3c3d`, migration 046, serta dampak password eksplisit pada klien API; jalankan migrasi ke staging dan QA akun operasional non-Demo dengan database terisolasi. Pastikan backup/restore dan risiko Program 04–06 (Supabase Vault penuh, FK historis, kapasitas Render, kredensial, PWA perangkat fisik) tetap di gate. Release production dan backfill ALFALAH perlu persetujuan owner tersendiri. Tidak ada push/deploy dari sesi ini.

## Baseline pekerjaan lokalisasi berikutnya

Branch setelah checkpoint ini adalah baseline **kode** untuk master prompt Comprehensive Indonesian Localization yang akan diberikan kemudian. Lokalisasi belum dimulai. Audit berikutnya perlu memetakan placeholder, bahasa/istilah pendidikan, Rupiah dan non-breaking space, nomor HP, tanggal, referensi luar negeri, template import/export, dan identitas produk dengan bukti layar/source. Perubahan lokalisasi dibatasi pada presentasi dan konten sesuai prompt; business logic serta refactor backend umum tidak termasuk. Pisahkan fixture Demo, data sekolah fiktif non-Demo, dan data production agar tidak mengubah catatan pelanggan pertama secara tidak sengaja.
