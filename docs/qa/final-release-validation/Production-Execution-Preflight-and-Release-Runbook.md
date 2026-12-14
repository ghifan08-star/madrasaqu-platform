# Production Execution Preflight, Migration 048–060, Storage & Release Runbook

Dokumen ini menyatukan seluruh persiapan teknis **read-only / pra-eksekusi** sebelum meminta persetujuan eksekusi production terpisah dari owner. Tidak ada mutasi production, migrasi production, perubahan environment Render, push/merge ke `main`, atau deployment yang dijalankan pada tahap ini.

---

## 1. Keputusan Produk yang Disetujui Owner (14 Desember 2026)

1. **Portal Siswa & Wali:** Seluruh fitur existing dipertahankan. Pengembangan akses rapor mandiri tambahan ditunda pasca-rilis awal.
2. **Koperasi / POS (`SalesOrdersModule` & `inventory`):** Fungsi Sales Order, stok, fulfillment, dan pembatalan dipertahankan. Status `PAID` dan `PARTIALLY_PAID` diblokir pada pembuatan Sales Order (backend `inventory.routes.ts` & `inventory.service.ts` serta dropdown UI `SalesOrdersModule.tsx`) karena payment ledger koperasi belum tersedia; hanya `PENDING` dan `WAIVED` yang diizinkan. Retur pasca-fulfillment tidak diklaim tersedia.
3. **Aset (`asset.routes.ts` & `asset.service.ts`):** Mekanisme disposal existing dengan pencatatan penanggung jawab (`approved_by` staf aktif satu sekolah), audit trail, metode disposal, dan nilai pemulihan disetujui untuk rilis awal. Route `POST /assets/disposals` dijaga oleh `requirePermission(['assets.disposal.manage'])`, `assetLifecycleScope`, dan guard status (`ASSIGNED`/`UNDER_MAINTENANCE`/`DISPOSED` ditolak). Workflow approval bertingkat dan modul lelang terpisah dijadwalkan berikutnya.
4. **Perpustakaan:** Pencatatan kunjungan fisik dijadwalkan berikutnya; seluruh fungsi sirkulasi, denda, laporan, master buku, dan ekspor CSV existing dipertahankan.
5. **GPS Live:** Tetap opsional dengan status `NOT_CONFIGURED` tanpa mengganggu kendaraan, rute, halte, alokasi siswa, dan catatan trip.
6. **Lokalisasi & Cetak PDF:** Bukti cetak PDF Chrome headless terverifikasi untuk halaman 6, 8, 14, 15 (termasuk perbaikan `@media print` di `AppShell.tsx` & `index.css`), serta verifikasi terarah sekolah Indonesia (`SMAIT Nurul Fikri`, `IDR` / `Rp 250.000`, `DD/MM/YYYY`) pada kuitansi tanpa mengubah fixture India atau data production.

---

## 2. Tahap A — Backup Read-Only Production Terbaru

**Tujuan:** Mengamankan titik pemulihan terbaru sebelum menyentuh data atau schema production.

1. Owner menjalankan skrip read-only berikut secara lokal dengan memasukkan URL PostgreSQL production secara tersembunyi (jangan tampilkan di chat/log/Git):
   ```bash
   bash packages/backend/tests/release-capture-readonly-snapshot.sh /private/tmp/madrasaqu-production-readonly-pre-release.dump
   ```
2. Pastikan skrip menampilkan `Snapshot verified` (hasil `pg_restore --file=/dev/null` exit 0) dan file berizin `0600`.

---

## 3. Tahap B — Preflight & Koreksi FK Production (`8+1` Yatim)

**Konteks:** Pada snapshot production 12 Desember (`_schema_migrations = 47`), terdapat tepat **8** `library_book_copies` tanpa parent di `library_books` dan **1** `student_transport_assignments.drop_stop_id` tanpa parent di `transport_route_stops` (semua pada `school_code = 'MAK'`). Berbeda dengan clone `pg_restore`, di production kedua constraint (`library_book_copies_book_id_fkey` dan `student_transport_assignments_drop_stop_id_fkey`) sudah terdaftar `convalidated = true`.

### 3.1 Query Preflight Read-Only (Jalankan di SQL Editor / `psql` read-only sebelum meminta izin eksekusi)

```sql
-- 1. Pastikan angka orphan tetap tepat 8 + 1
SELECT 'orphan_book_copies' AS item, count(*) AS total
FROM library_book_copies c
LEFT JOIN library_books b ON b.id = c.book_id
WHERE b.id IS NULL
UNION ALL
SELECT 'orphan_drop_stops' AS item, count(*) AS total
FROM student_transport_assignments a
LEFT JOIN transport_route_stops s ON s.id = a.drop_stop_id
WHERE a.drop_stop_id IS NOT NULL AND s.id IS NULL;

-- 2. Pastikan 0 transaksi hilir pada 8 copy yatim
SELECT
  (SELECT count(*) FROM library_issues i JOIN library_book_copies c ON c.id = i.book_copy_id LEFT JOIN library_books b ON b.id = c.book_id WHERE b.id IS NULL) AS issue_refs,
  (SELECT count(*) FROM library_lost_damaged d JOIN library_book_copies c ON c.id = d.book_copy_id LEFT JOIN library_books b ON b.id = c.book_id WHERE b.id IS NULL) AS lost_refs,
  (SELECT count(*) FROM library_reservations r JOIN library_book_copies c ON c.id = r.fulfilled_copy_id LEFT JOIN library_books b ON b.id = c.book_id WHERE b.id IS NULL) AS reservation_refs;

-- 3. Cek status constraint FK di production
SELECT conname, convalidated
FROM pg_constraint
WHERE conname IN ('library_book_copies_book_id_fkey', 'student_transport_assignments_drop_stop_id_fkey');
```

**Syarat lanjut:** `orphan_book_copies = 8`, `orphan_drop_stops = 1`, `issue_refs = 0`, `lost_refs = 0`, `reservation_refs = 0`. Jika salah satu angka berubah, **HENTIKAN** dan investigasi terlebih dahulu.

### 3.2 Rencana SQL Koreksi Konservatif Production (Diperkuat: Lock + Exact 9 UUID + Tenant MAK + Status)

```sql
BEGIN;

-- Cegah concurrent writes pada keempat tabel selama verifikasi, karantina, dan koreksi
LOCK TABLE public.library_book_copies, public.library_books, public.student_transport_assignments, public.transport_route_stops IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  expected_copies uuid[] := ARRAY[
    'a8a2ceef-7242-454d-9b89-f6c595c4e3c5'::uuid,
    'b9d1fa3b-f268-41fa-8e84-a798ac2e7b50'::uuid,
    '2d34018a-5b51-41b9-924d-790cdb18f2d0'::uuid,
    '0160ede2-9387-47ae-ba11-b1a7cd215f63'::uuid,
    '7ac9a4cc-564c-4ed0-ad59-fcbd08ff1042'::uuid,
    '3f179ef9-34bf-4c55-9850-2b13f0a59364'::uuid,
    'ae994c30-9396-42ad-bd94-9fc37a8054e0'::uuid,
    'feedfaf0-b12f-497c-b2c7-34b949ed5af2'::uuid
  ];
  expected_assignment uuid := 'fac5f14f-bed6-4e35-948f-e09534bb72b0'::uuid;
  actual_copy_count int;
  actual_assign_count int;
BEGIN
  SELECT count(*) INTO actual_copy_count
  FROM library_book_copies c
  LEFT JOIN library_books b ON b.id = c.book_id
  JOIN schools s ON s.id = c.school_id
  WHERE b.id IS NULL AND s.school_code = 'MAK' AND c.status = 'AVAILABLE' AND c.id = ANY(expected_copies);

  SELECT count(*) INTO actual_assign_count
  FROM student_transport_assignments a
  LEFT JOIN transport_route_stops st ON st.id = a.drop_stop_id
  JOIN schools s ON s.id = a.school_id
  WHERE a.drop_stop_id IS NOT NULL AND st.id IS NULL AND s.school_code = 'MAK' AND a.status = 'ACTIVE' AND a.id = expected_assignment;

  IF actual_copy_count <> 8 OR actual_assign_count <> 1
     OR (SELECT count(*) FROM library_book_copies c LEFT JOIN library_books b ON b.id = c.book_id WHERE b.id IS NULL) <> 8
     OR (SELECT count(*) FROM student_transport_assignments a LEFT JOIN transport_route_stops st ON st.id = a.drop_stop_id WHERE a.drop_stop_id IS NOT NULL AND st.id IS NULL) <> 1 THEN
    RAISE EXCEPTION 'Aborted: orphan records do not match exact preflight UUID/tenant/status';
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS maintenance;
REVOKE ALL ON SCHEMA maintenance FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON SCHEMA maintenance FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON SCHEMA maintenance FROM authenticated; END IF;
END $$;

CREATE TABLE IF NOT EXISTS maintenance.release_orphan_quarantine (
  source_table TEXT NOT NULL,
  row_id UUID NOT NULL,
  original_row JSONB NOT NULL,
  action TEXT NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source_table, row_id)
);

ALTER TABLE maintenance.release_orphan_quarantine ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE maintenance.release_orphan_quarantine FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE maintenance.release_orphan_quarantine FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE maintenance.release_orphan_quarantine FROM authenticated; END IF;
END $$;

INSERT INTO maintenance.release_orphan_quarantine(source_table, row_id, original_row, action)
SELECT 'library_book_copies', c.id, to_jsonb(c), 'remove orphan copy from active inventory'
FROM library_book_copies c LEFT JOIN library_books b ON b.id = c.book_id
WHERE b.id IS NULL
ON CONFLICT (source_table, row_id) DO NOTHING;

INSERT INTO maintenance.release_orphan_quarantine(source_table, row_id, original_row, action)
SELECT 'student_transport_assignments', a.id, to_jsonb(a), 'clear missing drop_stop_id'
FROM student_transport_assignments a
LEFT JOIN transport_route_stops s ON s.id = a.drop_stop_id
WHERE a.drop_stop_id IS NOT NULL AND s.id IS NULL
ON CONFLICT (source_table, row_id) DO NOTHING;

DO $$ BEGIN
  IF (SELECT count(*) FROM maintenance.release_orphan_quarantine) <> 9 THEN
    RAISE EXCEPTION 'Aborted: quarantine row count must be 9';
  END IF;
  IF EXISTS (SELECT 1 FROM library_issues i JOIN maintenance.release_orphan_quarantine q ON q.source_table = 'library_book_copies' AND q.row_id = i.book_copy_id)
     OR EXISTS (SELECT 1 FROM library_lost_damaged d JOIN maintenance.release_orphan_quarantine q ON q.source_table = 'library_book_copies' AND q.row_id = d.book_copy_id)
     OR EXISTS (SELECT 1 FROM library_reservations r JOIN maintenance.release_orphan_quarantine q ON q.source_table = 'library_book_copies' AND q.row_id = r.fulfilled_copy_id) THEN
    RAISE EXCEPTION 'Aborted: orphan copy has downstream transaction';
  END IF;
END $$;

DELETE FROM library_book_copies c
WHERE EXISTS (SELECT 1 FROM maintenance.release_orphan_quarantine q WHERE q.source_table = 'library_book_copies' AND q.row_id = c.id);

UPDATE student_transport_assignments a
SET drop_stop_id = NULL
WHERE EXISTS (SELECT 1 FROM maintenance.release_orphan_quarantine q WHERE q.source_table = 'student_transport_assignments' AND q.row_id = a.id);

DO $$ BEGIN
  IF (SELECT count(*) FROM library_book_copies c LEFT JOIN library_books b ON b.id = c.book_id WHERE b.id IS NULL) <> 0
     OR (SELECT count(*) FROM student_transport_assignments a LEFT JOIN transport_route_stops s ON s.id = a.drop_stop_id WHERE a.drop_stop_id IS NOT NULL AND s.id IS NULL) <> 0 THEN
    RAISE EXCEPTION 'Aborted: orphan references remain';
  END IF;
END $$;

COMMIT;
```

Setelah eksekusi, ambil backup ulang dan verifikasi `pg_restore --exit-on-error` ke clone lokal lulus tanpa error FK.

---

## 4. Tahap C — Review Migration `048–060` & Rencana Rollback

Seluruh migrasi `048–060` bersifat **aditif / non-destruktif** terhadap data bisnis existing (tidak menyentuh migrasi inti `001–024`):

| Versi | File | Ringkasan Perubahan | Status Uji |
|---|---|---|---|
| `048` | `048_missing_route_permission_catalog.sql` | Menambah katalog permission yang hilang (`INSERT ... ON CONFLICT DO NOTHING`, tanpa auto-grant). | Lulus di clone 047→057 & staging |
| `049` | `049_library_copy_code_counter.sql` | Tabel counter `library_copy_code_counters` + fungsi atomik kode eksemplar. | Lulus di clone 047→057 & staging |
| `050` | `050_library_copy_counter_acl.sql` | Pembatasan ACL `REVOKE ALL` / `GRANT` pada counter perpustakaan. | Lulus di clone 047→057 & staging |
| `051` | `051_school_storage_object_ownership.sql` | Tabel `school_storage_objects` dengan RLS & `REVOKE` dari `anon`/`authenticated`. | Lulus di clone 047→057 & staging |
| `052` | `052_school_localization_atomic.sql` | RPC atomik simpan pengaturan & lokalisasi sekolah + audit. | Lulus di clone 047→057 & staging |
| `053` | `053_user_taxonomy_sync_atomic.sql` | RPC sinkronisasi taksonomi pengguna secara atomik. | Lulus di clone 047→057 & staging |
| `054` | `054_role_permissions_replace_atomic.sql` | RPC penggantian grant permission role secara atomik. | Lulus di clone 047→057 & staging |
| `055` | `055_user_roles_replace_atomic.sql` | RPC penggantian role pengguna secara atomik. | Lulus di clone 047→057 & staging |
| `056` | `056_user_location_access_replace_atomic.sql` | RPC penggantian akses cabang pengguna secara atomik. | Lulus di clone 047→057 & staging |
| `057` | `057_role_create_with_grants_atomic.sql` | RPC pembuatan role + grant awal secara atomik. | Lulus di clone 047→057 & staging |
| `058` | `058_disposed_asset_movement_guard.sql` | Trigger `trg_guard_disposed_asset_movement` mencegah mutasi aset `DISPOSED`/`RETIRED`. | Lulus clean 001–060 & upgrade 057→060 |
| `059` | `059_disposed_asset_maintenance_guard.sql` | Trigger `trg_guard_disposed_asset_maintenance` mencegah servis aset `DISPOSED`/`RETIRED`. | Lulus clean 001–060 & upgrade 057→060 |
| `060` | `060_library_issue_copy_lock.sql` | Trigger `trg_guard_library_issue_copy_lock` mengunci baris copy untuk cegah double-loan konkuren. | Lulus clean 001–060 & upgrade 057→060 |

**Rencana Rollback:**
1. **Rollback Penuh (Utama):** Restore database dari backup terverifikasi (`Tahap A` / pasca-koreksi FK) + kembalikan artefak backend/frontend ke commit sebelumnya.
2. **Rollback Darurat Trigger `058–060` (jika hanya guard trigger perlu dilepas tanpa mundur penuh):**
   ```sql
   DROP TRIGGER IF EXISTS trg_guard_library_issue_copy_lock ON public.library_issues;
   DROP FUNCTION IF EXISTS public.guard_library_issue_copy_lock();
   DROP TRIGGER IF EXISTS trg_guard_disposed_asset_maintenance ON public.asset_maintenance;
   DROP FUNCTION IF EXISTS public.guard_disposed_asset_maintenance();
   DROP TRIGGER IF EXISTS trg_guard_disposed_asset_movement ON public.asset_movements;
   DROP FUNCTION IF EXISTS public.guard_disposed_asset_movement();
   ```

---

## 5. Tahap D — Konfigurasi Supabase Storage (`madrasaqu-db`) & Render

Dilakukan **hanya setelah** migrasi `048–060` terpasang dan izin konfigurasi/restart diberikan owner:

1. **Supabase Dashboard (`madrasaqu-db`):**
   - Storage → Buckets → buat bucket bernama `school-documents`.
   - Pastikan **Public bucket = OFF (Private)**, batas ukuran berkas `10 MB`, tanpa public read/write policy.
   - Project Settings → API Keys → salin URL proyek dan legacy `service_role` key melalui dashboard aman (jangan tempel ke chat/repo).
2. **Render (`madrasaqu-platform`):**
   - Environment → tambahkan `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY`.
   - Perubahan environment memicu restart service backend (memerlukan izin restart/deployment).
3. **Verifikasi Storage Pasca-Aktif:**
   - Uji upload berkas pada tenant sah → cek baris di `school_storage_objects` → uji signed URL download → uji penolakan unsigned/tenant asing/uploader asing/objek lama tanpa metadata → uji readback setelah restart → bersihkan objek uji.

---

## 6. Tahap E — Deployment Terkoordinasi, Verifikasi Live & Acceptance

1. **Urutan Deployment:**
   1. Backup read-only terbaru + preflight & eksekusi koreksi FK `8+1` + verifikasi dump/restore clone.
   2. Jalankan migrasi `048–060` pada database production (`madrasaqu-db`).
   3. Konfigurasi bucket privat `school-documents` + env `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` di Render.
   4. Merge/push `fix/first-customer-uat-corrective` ke `main` (memicu deploy frontend Hostinger dan backend Render karena menyentuh `packages/backend` dan `packages/frontend`).
2. **Verifikasi Live:** Login akun operasional non-Demo (Super Admin, Admin Cabang, Kepala Sekolah, Guru, Siswa dari macOS Keychain), smoke halaman inti, isolasi tenant/cabang, upload/download Storage privat, dan verifikasi Koperasi `PENDING`/`WAIVED`.
3. **Independent Customer Acceptance:** Uji penerimaan oleh pihak sekolah/pelanggan independen pada alur operasional inti sebelum pengumuman commercial launch.
