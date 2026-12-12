# Checkpoint 58 — Siklus inventaris dan ledger PostgreSQL lokal

Lanjutan `d924a02`; seluruh mutasi pada `madrasaqu_corrective_057_clean` disposable dengan akun admin DPA fixture. Tidak ada production mutation, push, merge atau deployment; file owner/Antigravity tidak disentuh.

Tes HTTP membuat kategori, subkategori, satuan, merek, produk, dan SKU terkait. Opening stock 10, penerimaan 5, pengeluaran 3, penyesuaian turun 2 menghasilkan saldo 10 pada API dan `inventory_stock` PostgreSQL. Ledger PG/API mencatat empat gerakan dengan saldo berantai 0→10→15→12→10. Tes diulang dengan SKU kedua; direct GET SKU dari tenant GWI menghasilkan 404 dan Student 403.

Browser `Buku Mutasi Barang` semula kosong meski API berisi data: `api.get` mengembalikan `data.data` (array), sedangkan modul memperlakukannya sebagai envelope `{data,total}`. Client diberi `getEnvelope` khusus yang menjaga kontrak backend dan Mode Demo; modul memakai envelope itu. Browser retest menampilkan 8 gerakan dari dua SKU, pencarian SKU menjadi 4 baris, filter `STOCK_OUT` menjadi 1 baris untuk SKU terpilih. Tampilan negatif sebelumnya `--2` kini `-2`. `npm run build` lulus setelah perubahan. Footer jumlah hasil pencarian disesuaikan; belum ada retest browser khusus footer tersebut. Browser formulir master/stok, vendor/PO/SO, ekspor dan pagination >50 tetap terbuka pada matriks.
