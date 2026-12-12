# Backup & Restore Verification

**PASS pada PostgreSQL disposable lokal; BLOCKED untuk backup production/staging representatif.** PostgreSQL 17 loopback port 55439, tanpa pembacaan secret atau data production.

| Putaran | Sumber → target disposable | Hasil |
|---|---|---|
| 1 | `madrasaqu_corrective_057_clean` → `madrasaqu_release_restore_1796999085` | `pg_dump -Fc`, `createdb`, `pg_restore --exit-on-error` lulus; 130 tabel, 568 baris, 57 migration, 6 user, 156 permission, 0 UUID tidak valid cocok. Tidak ada credential pada sumber, maka hash belum diuji pada putaran ini. |
| 2 | Target putaran 1 + satu credential fiktif → `madrasaqu_release_hash_restore_1796999172` | 130 tabel, 569 baris, 437 FK; SHA-256 seluruh isi tabel pada kedua DB sama (`fa5b3b2241fe853fb25a1dc2007d0ff2d2419d01065cdc0bb2fb6a73cc527861`). Password hash sama dan `verifyPassword` berhasil; plaintext tidak dicetak. |

Putaran pertama sempat gagal pada **skrip pembanding** karena nama tabel ledger diasumsikan `_migrations`; ledger sebenarnya `_schema_migrations`. Dump dan restore tidak gagal; pembanding dikoreksi dan lulus. File dump sementara putaran kedua dihapus setelah tes; database disposable dibiarkan untuk inspeksi lokal. Tes ini membuktikan logical dump/restore dari database kecil, bukan keberhasilan backup eksternal, PITR, restore data production, atau konsistensi object storage.

| Putaran terbaru | Sumber → target disposable | Hasil |
|---|---|---|
| 3 | `madrasaqu_corrective_057_clean` → `madrasaqu_release_restore_052` | `pg_dump -Fc` dan `pg_restore --exit-on-error` lulus. Perbandingan seluruh 130 tabel: 939 baris, 57 migration, 9 credential fiktif termasuk hash, 156 permission; checksum isi setiap tabel sama, 0 FK tidak tervalidasi. |
| Upgrade 056→057 | Clone dump sumber → `madrasaqu_release_upgrade_052`; fungsi dan ledger 057 dilepas hanya pada clone untuk merepresentasikan baseline 056 | Migration engine menerapkan 057 saja (56 skipped). 130 tabel, 939 baris, permission dan hash tetap cocok; nama 57 migration lengkap, fungsi `role_create_with_grants_atomic` hadir. Timestamp ledger yang baru memang berbeda. Snapshot production representatif tetap belum tersedia. |

| Rollback rehearsal 12 Desember | `madrasaqu_corrective_057_clean` → dump lokal → `madrasaqu_release_rollback_053`; toggle `homework` diubah hanya pada clone, clone dibuang dan dipulihkan dari dump | **PASS lokal**: 130 tabel, 1.289 row, 57 migration, 10 credential fiktif termasuk hash, 156 permission. Checksum isi seluruh tabel sama dengan sumber, 0 FK tidak tervalidasi. Dump sementara dihapus setelah verifikasi. Ini memulihkan data dari backup, bukan rollback in-place migration production. |

Sebelum release: uji backup terjadwal, enkripsi, retensi, salinan di lokasi terpisah, restore berkala, waktu pemulihan, serta kecocokan seluruh objek file dan metadata. [Dokumentasi PostgreSQL](https://www.postgresql.org/docs/current/app-pgdump.html) menyebut dump satu database dan tidak menjadikannya satu-satunya strategi backup rutin produksi; kebutuhan cluster/global roles dan WAL harus dinilai.

**Prosedur snapshot representatif:** `packages/backend/tests/release-capture-readonly-snapshot.sh` menerima path baru `/private/tmp/madrasaqu-production-readonly-*.dump`, meminta URL PostgreSQL secara tersembunyi, dan menjalankan `pg_dump` schema `public` dengan transaksi read-only, custom format, mode file 0600, tanpa memasukkan secret ke argv/log/Git. Uji prosedur pada PG disposable lulus; dump uji dihapus. Owner harus menjalankannya sendiri memakai URL production dari dashboard yang benar, tanpa mengirim URL ke chat. Setelah itu berikan **path file saja** untuk restore/upgrade pada clone lokal. Percobaan production read-only dicatat di bawah. Dashboard Supabase read-only 12 Desember menunjukkan ledger production 47 migration dan tidak ada backup terjadwal di overview proyek Free; upgrade 048–057 pada clone snapshot tersebut tetap menunggu file.

**Percobaan production read-only pertama 12 Desember:** file privat `/private/tmp/madrasaqu-production-readonly-20261212.dump` memiliki header/TOC, tetapi gagal dipindai penuh dan gagal `pg_restore` ke clone kosong (`end of file`). File sumber tidak diubah/dihapus; clone disposable yang sempat dibuat sudah dibuang. Tidak ada migration atau query tulis production. Skrip diperketat pada checkpoint `ed611c5` agar menjalankan `pg_restore --file=/dev/null` terhadap seluruh arsip sebelum melaporkan sukses dan menghapus output baru yang tidak lengkap. Snapshot ulang harus memakai nama file berbeda dan menunggu pesan `Snapshot verified`.
