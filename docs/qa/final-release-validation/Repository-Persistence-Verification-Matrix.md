# Repository Persistence Verification Matrix — 21 repository

Status **operasi penuh**. Bukti parsial tidak menaikkan seluruh repository menjadi PASS. Adapter provider aktif belum diuji. Mode Demo memori tetap sah.

| Repository | Status operasi penuh | Bukti parsial | Sisa gate |
|---|---|---|---|
| `academic.repository` | NOT TESTED | Sesi, kelas, rombel, mapel dan dua relasi dibuat via HTTP pada PG 057; enam tabel terisi, API readback tenant sah/asing tepat; sesi tampil di browser sesudah restart. PG offering/enrollment dan Teacher scope checkpoint 31, 41. | Update/delete, enrollment penuh, rollback/concurrency dan adapter provider. |
| `access-control.repository` | NOT TESTED | RPC role/grant/user roles/location access PG; checkpoint 44–48. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `admissions.repository` | NOT TESTED | Sumber/enquiry/follow-up PG; browser enquiry→application→konversi siswa hasil `ADM-2026-9068`; refresh dan SQL membuktikan application ADMITTED, profil siswa dan enrollment masing-masing satu. Tes atomic PG sebelumnya lulus. | Matriks metode CRUD, tenant, rollback, readback setelah restart dan adapter provider. |
| `asset.repository` | NOT TESTED | Tes lifecycle PG lama; seluruh metode belum. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `attendance.repository` | NOT TESTED | Tes backend memory dan API PG terpilih. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `audit.repository` | NOT TESTED | Inventaris cabang source dan suite backend; belum ada bukti PG per metode. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `communication.repository` | NOT TESTED | Inventaris cabang source dan suite backend; belum ada bukti PG per metode. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `config.repository` | NOT TESTED | Settings/lokalisasi PG transaksi; checkpoint 31–32, 40. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `credentials.repository` | NOT TESTED | False success delete diperbaiki; checkpoint 33. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `exams.repository` | NOT TESTED | Projection mark/result PG; E2E belum. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `extended-records.repository` | NOT TESTED | Dokumen dan kualifikasi PG + rollback batch; checkpoint 36, 43. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `fees.repository` | NOT TESTED | Enam projection PG dan transaksi atomic lama; browser pos→struktur→tagihan→pembayaran kas→kuitansi dua periode fiktif lulus. Generate ulang periode sama melewati duplikat. SQL read-only mengonfirmasi relasi pos/struktur/demand/payment/receipt; pratinjau kuitansi sesudah POST diperbaiki dan retest browser lulus. | Refund, adjustment, semua metode CRUD, tenant/role negatif, restart, dan adapter provider. |
| `inventory.repository` | NOT TESTED | SKU nullable dan transaksi stok/PO lama; E2E belum. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `library.repository` | NOT TESTED | Counter copy concurrency dan sirkulasi API/PG parsial. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `location.repository` | NOT TESTED | CRUD/readback/tenant/archive PG; checkpoint 33. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `profile.repository` | NOT TESTED | Inventaris cabang source dan suite backend; belum ada bukti PG per metode. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `school.repository` | NOT TESTED | Archive Supabase fail-closed; checkpoint 32. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `taxonomy.repository` | NOT TESTED | Jabatan browser→PG→API→refresh/relogin/restart; CRUD jabatan kedua via API/PG dan PUT lintas tenant ditolak tanpa perubahan. Kategori, subkategori, tag dan label dibuat browser, terbukti di PG/API tenant sah/asing dan setelah refresh. Mapping PG serta RPC checkpoint 37, 41–42. | Update/delete/filter browser semua entity, rollback/concurrency dan adapter provider. |
| `timetable.repository` | NOT TESTED operasi penuh | Browser konfigurasi V1, penugasan guru dan slot siswa V2/V3; PG master/detail 0/1/2, versi aktif tunggal dan refresh cocok. Bug field hidrasi/arsip sebelum gagal diperbaiki dengan transaksi snapshot PG. Tes PG injection FK rollback, konkurensi satu pemenang, aktivasi, tenant asing lulus. | Hapus slot, cetak/export, browser aktivasi, repository method lain dan adapter provider. |
| `transport.repository` | NOT TESTED | API/PG alur terbatas pada audit baseline. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
| `user.repository` | NOT TESTED | Identity fail-closed/tenant PG; checkpoint 33. | Matriks metode CRUD, tenant, rollback, readback, restart dan adapter provider. |
