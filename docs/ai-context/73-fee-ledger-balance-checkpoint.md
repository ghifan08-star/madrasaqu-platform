# Checkpoint 73 — ledger piutang PostgreSQL

13 Desember 2026, setelah `abf3212`, branch `fix/first-customer-uat-corrective`. Database disposable lokal dan browser admin fiktif; production tidak disentuh. File owner/Antigravity modified/untracked tetap dipertahankan.

Halaman 9 semula menampilkan piutang, tetapi modal Catatan Biaya Siswa salah menyatakan tidak ada transaksi. API `GET /fees/ledger/:studentUserId` mengembalikan HTTP 400 `adj.approved_at.split is not a function`: PostgreSQL memberi objek `Date`, sedangkan adapter lain string. Repository kini menormalisasi keduanya. Ledger juga semula mengabaikan pembayaran `REFUNDED` padahal refund dicatat sebagai debit terpisah, sehingga saldo terlalu tinggi 100000. Pembayaran tersebut kini tetap masuk ledger.

Bukti setelah perbaikan: API lokal HTTP 200, 9 baris (3 demand, 2 payment, waiver, discount, 2 refund), saldo akhir 195000. Agregat PG: original demand 300000, adjustment 15000, pembayaran bruto 200000, refund 110000, jadi outstanding 195000. Browser menunjukkan nama lengkap `CalonQA Release`, NIS `ADM-2026-9068`, net 285000, paid net 90000, outstanding 195000; modal ledger berakhir 195000, pencarian NIS tepat satu siswa. Tes `fee-ledger-postgres-shape.test.ts` PASS 1/1. Build backend/frontend PASS; full backend regression **326/326 PASS** (28 suite). Reload browser mengembalikan workspace ke Dasbor sesuai perilaku tab existing; API/PG tetap menyimpan data.

Status matriks tetap **8 PASS, 47 PARTIAL, 0 FAIL, 1 BLOCKED GPS opsional**. Halaman 9 tetap PARTIAL karena variasi laporan/ekspor browser serta role negatif belum lengkap. Lanjutkan kelompok keuangan pada halaman 10–11, lalu kelompok berikutnya pada worklist tetap. Jangan ulang retest piutang ini tanpa regresi yang relevan.
