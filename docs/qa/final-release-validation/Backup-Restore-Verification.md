# Backup & Restore Verification

**PASS pada PostgreSQL disposable lokal; BLOCKED untuk backup production/staging representatif.** PostgreSQL 17 loopback port 55439, tanpa pembacaan secret atau data production.

| Putaran | Sumber → target disposable | Hasil |
|---|---|---|
| 1 | `madrasaqu_corrective_057_clean` → `madrasaqu_release_restore_1796999085` | `pg_dump -Fc`, `createdb`, `pg_restore --exit-on-error` lulus; 130 tabel, 568 baris, 57 migration, 6 user, 156 permission, 0 UUID tidak valid cocok. Tidak ada credential pada sumber, maka hash belum diuji pada putaran ini. |
| 2 | Target putaran 1 + satu credential fiktif → `madrasaqu_release_hash_restore_1796999172` | 130 tabel, 569 baris, 437 FK; SHA-256 seluruh isi tabel pada kedua DB sama (`fa5b3b2241fe853fb25a1dc2007d0ff2d2419d01065cdc0bb2fb6a73cc527861`). Password hash sama dan `verifyPassword` berhasil; plaintext tidak dicetak. |

Putaran pertama sempat gagal pada **skrip pembanding** karena nama tabel ledger diasumsikan `_migrations`; ledger sebenarnya `_schema_migrations`. Dump dan restore tidak gagal; pembanding dikoreksi dan lulus. File dump sementara putaran kedua dihapus setelah tes; database disposable dibiarkan untuk inspeksi lokal. Tes ini membuktikan logical dump/restore dari database kecil, bukan keberhasilan backup eksternal, PITR, restore data production, atau konsistensi object storage.

Sebelum release: uji backup terjadwal, enkripsi, retensi, salinan di lokasi terpisah, restore berkala, waktu pemulihan, serta kecocokan seluruh objek file dan metadata. [Dokumentasi PostgreSQL](https://www.postgresql.org/docs/current/app-pgdump.html) menyebut dump satu database dan tidak menjadikannya satu-satunya strategi backup rutin produksi; kebutuhan cluster/global roles dan WAL harus dinilai.
