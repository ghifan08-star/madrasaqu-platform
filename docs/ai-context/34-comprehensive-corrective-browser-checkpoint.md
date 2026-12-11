# Checkpoint 4 — browser operasional lokal, 11 Desember 2026

Browser in-app membuka build frontend lokal melalui proxy loopback ke backend `NODE_ENV=test` dan PostgreSQL disposable `madrasaqu_corrective_clean` (port 55439). Guard `MADRASAQU_LOCAL_PG_TEST=1` kini menerima hanya nama database corrective disposable pada port itu. Tidak ada .env yang dimuat oleh backend tes. Fixture satu akun School Director dan cabang dibuat khusus pada database disposable, kemudian dihapus setelah uji.

## Hasil teramati

| Pemeriksaan | Hasil browser |
|---|---|
| Mode Demo | Dasbor simulasi terbuka, label `MODE DEMO` terlihat, lalu keluar kembali ke login. Ini hanya bukti UI simulasi. |
| Login operasional non-Demo | Akun fiktif lokal berhasil login; dasbor menunjukkan sekolah dan cabang fixture yang benar. Tidak ada label Mode Demo. |
| Permission shortcut | Akun Director fixture tanpa `fees.payments.create` tidak melihat shortcut Input SPP pada akses cepat dasbor. Akses direct URL dan seluruh role belum diretest. |
| Refresh | Setelah reload, heading dasbor dan identitas akun tetap muncul; loading sesi berakhir. |
| Logout/login ulang | Logout kembali ke layar login; login ulang berhasil. |
| Restart backend | Backend lokal dihentikan dan dimulai lagi dengan PostgreSQL yang sama; reload browser sempat menampilkan loading lalu kembali ke dasbor akun/cabang yang sama. |

Build lokal pertama ternyata memuat URL API production dari konfigurasi Vite dan browser menampilkan `Failed to fetch`; tidak ada transaksi data production yang dilakukan. Build uji kemudian dibuat dengan `VITE_API_URL=http://127.0.0.1:5179`. Pemeriksaan hasil bundle memastikan URL loopback ada dan URL API production tidak ada sebelum uji operasional dilanjutkan. Build ini hanya artefak lokal terabaikan Git. Tes browser belum membuktikan pengelolaan data per modul, persistence write, role negatif, atau semua 56 halaman.

Backend dan proxy lokal dihentikan sesudah uji. Kredensial fixture dan respons token lokal sementara dibersihkan. Tidak ada push, merge, deployment, atau migrasi production.
