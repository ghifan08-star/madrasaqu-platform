# Checkpoint inventaris dan pengadaan — 13 Desember 2026

Branch `fix/first-customer-uat-corrective`; checkpoint ini melanjutkan `82-inventory-master-browser-checkpoint.md`. Hanya PostgreSQL disposable `127.0.0.1:55439/madrasaqu_corrective_057_clean`, backend/frontend lokal, dan fixture fiktif yang digunakan. Tidak ada akses mutasi production.

## Hasil baru

- Halaman 31 PO: browser membuat `PO-2026-170199`, menerima 1+1 unit dan menampilkan Received. PostgreSQL membaca 2/2 unit, total 3000, ledger 10→11→12. Logout/login tetap menampilkan PO. Form PO kini menunggu metadata vendor/SKU/lokasi sebelum mengizinkan create dan menjelaskan prerequisite vendor aktif.
- Halaman 33 adjustment: browser membuat `ADJ-2026-804360` naik 1; PostgreSQL membaca alasan Found Items, detail INCREASE dan ledger 12→13. Bukti penurunan stok terdahulu tetap berlaku.
- Halaman 34 ledger: CSV penuh 16 baris/12 kolom dan filter Adjustment In 1/12 dapat diunduh serta dibaca. Pagination browser dengan 40 baris fixture sementara menghasilkan halaman 1 = 50/56, halaman 2 = 6/56, Prev kembali ke halaman 1. Fixture pagination telah dibersihkan; query sesudahnya membaca 0 fixture dan 16 ledger asli. Student 403, admin cabang terhadap lokasi lain 403.
- Halaman 35 SO: browser membuat `SO-2026-143151`, 2×1500, diskon 100, status pembayaran PENDING. Pemenuhan 1+1 mengubah Confirmed→Partially Fulfilled→Fulfilled; PostgreSQL membaca subtotal 3000, diskon 100, total 2900 dan dua ledger −1 (13→12→11). Setelah refresh/relogin, SO tetap terlihat. Default pembayaran form baru diubah dari PAID ke PENDING dan diverifikasi di browser.
- Tes negatif menemukan `issued_to_id` stock-out dan `customer_id` SO dapat menunjuk UUID user tenant asing meski transaksi milik sekolah sendiri. Service kini memeriksa user dalam `schoolId` sebelum mutasi. `release-inventory-recipient-tenant-http.ts` PASS: kedua referensi asing 400, stock-out tidak bertambah, Student pada ledger 403, selector cabang lain 403. Backend build dan frontend build PASS.

Satu percobaan awal tes negatif keliru memakai ID kosong dari bentuk respons `/auth/me` sehingga sempat membuat stock-out fixture `ISS-2026-876523`. Setelah identitas fixture diperbaiki, transaksi percobaan itu dibatalkan **hanya pada database disposable** dengan transaksi lokal bersyarat: satu baris saldo dikembalikan 9→10, satu ledger dan satu header fixture dihapus. PostgreSQL memverifikasi header 0, ledger fixture pagination 0, saldo SKU terkait 10. Tidak ada data pelanggan atau production yang disentuh.

Matriks 56 halaman sekarang: 30 PASS, 25 PARTIAL, 0 FAIL, 1 BLOCKED GPS opsional; 50 operasi/skenario bernama masih terbuka. Baris 31, 33, 34 sekarang PASS. Baris 32 dan 35 tetap PARTIAL secara jujur.

## Lanjutan tetap

1. Halaman 32: pilih dan simpan penerima siswa/pegawai yang sah secara terstruktur dengan scope tenant/cabang. Form saat ini hanya memilih *jenis* dan tidak mengisi `issued_to_id`. Jangan mengklaim penyerahan ke orang tertentu dari data tersebut.
2. Halaman 35: uji pembatalan SO lewat browser. Status PAID sekarang pilihan manual tanpa bukti pembayaran/kuitansi; penerimaan kas dan retur belum tersedia sebagai operasi existing. Jangan menandainya sebagai kasir pembayaran lengkap tanpa keputusan produk dan pengujian.
3. Teruskan kelompok aset 36–42, perpustakaan 43–50, settings/permission/portal/SaaS 51–56, dan baris PARTIAL lain pada matriks. Uji operasi bernama yang belum selesai, bukan ulangi PASS.
4. Setelah pekerjaan lokal selesai, jalankan regression penuh, perbarui laporan serta handover Antigravity. Koreksi FK, Storage utama, migration dan deployment production tetap tahap terpisah dengan persetujuan owner.

Perubahan owner/Antigravity yang sudah kotor sebelum checkpoint sengaja tidak disentuh atau di-stage. Tidak ada secret dalam dokumen ini.
