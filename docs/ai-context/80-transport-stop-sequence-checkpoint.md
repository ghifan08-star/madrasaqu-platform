# Checkpoint 80 — urutan halte setelah penghapusan

13 Desember 2026, branch `fix/first-customer-uat-corrective`. HEAD sebelumnya `f70af1a`. PostgreSQL disposable port 55439, backend port 4000 dan frontend port 5179 masih aktif. Perubahan modified/untracked owner/Antigravity tetap dipertahankan.

Browser admin DPA membuat `Halte Browser 13DEC` pada rute fixture, mengurutkan ke posisi 1, mengubah pickup 07:30→07:25, lalu menghapusnya. Sebelum perbaikan, halte asli satu-satunya tertinggal bernomor 2. `transport.repository.deleteStop` kini memadatkan urutan seluruh halte aktif dalam transaksi yang sama setelah soft delete; nomor halte arsip tetap negatif untuk menjaga unique constraint dan jejak audit. Regresi `release-transport-remaining-http.ts` menjalankan tambah→urut→hapus, memeriksa sisa halte tepat posisi 1 di PostgreSQL, serta Student/tenant negatif: PASS. `npm run build:backend`: PASS. Browser setelah backend restart/relogin menampilkan halte asli posisi 1; PostgreSQL juga membaca posisi 1 dan arsip fixture terjaga.

Browser halaman pengemudi menyimpan nomor SIM fixture `SIM-QA-2026-001`, dibaca kembali dari PostgreSQL. Tes API masa berlaku SIM sebelumnya dan ulang regresi membaca 2027-12-31. Penugasan SIM pada kendaraan adalah field terpisah dan belum diuji dari form browser.

Matriks kini 18 PASS, 37 PARTIAL, 0 FAIL, 1 BLOCKED GPS opsional. Halaman 22 PASS. Kelompok transportasi masih terbuka pada alokasi siswa, pembatalan/insiden trip browser, dashboard dan ekspor laporan. Lanjutkan kelompok itu sebelum inventaris. Tidak ada mutation production, push, merge, atau deployment.
