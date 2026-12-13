# Checkpoint 70 — akademik halaman 4–6

13 Desember 2026, sesudah `b852078`, branch `fix/first-customer-uat-corrective`. Browser non-Demo admin fiktif memakai backend lokal dan PostgreSQL disposable `127.0.0.1:55439/madrasaqu_corrective_057_clean`. Production tidak diakses. Perubahan owner/Antigravity tetap dipertahankan.

- **4 Kelompok mata pelajaran:** edit deskripsi `REL-GRP-1211` melalui browser tampil dan tersimpan di PostgreSQL. Pencarian kode dan empty state lulus. Grup fiktif `REL-WEB-GRP-13` dibuat lalu dihapus; baris asli tetap tersimpan dengan `deleted_at`. API lifecycle dan penolakan Student/tenant asing dari checkpoint sebelumnya tetap berlaku. **PASS fungsi existing.**
- **5 Konfigurasi jam:** browser menolak waktu mulai 15:00 setelah akhir 14:00. Nilai 08:15 juga ditolak karena periode 45 menit melampaui awal istirahat 11:00. Konfigurasi valid 07:15 menghasilkan V5 ACTIVE, 8 periode dan satu istirahat. PostgreSQL menegaskan V5 ACTIVE, V3/V4 ARCHIVED, dan 2 detail yang terbawa. Empat batas API negatif serta tenant/role negatif telah diuji sebelumnya. **PASS fungsi existing.**
- **6 Jadwal siswa:** browser menghapus slot Senin periode 1 dan membuat V6 ACTIVE dengan 1 detail. Tombol riwayat mengaktifkan V5 kembali; PostgreSQL menegaskan V5 ACTIVE dengan 2 detail, V6 ARCHIVED dengan 1 detail. Tombol Cetak Jadwal memicu dialog browser yang tidak menyelesaikan aksi, sehingga cetak fisik/PDF belum terbukti. **PARTIAL.**

Matriks existing: **7 PASS (1–5, 53, 56), 48 PARTIAL, 0 FAIL, 1 BLOCKED GPS opsional**. Build dan regresi lengkap pada checkpoint 69 tetap berlaku karena tidak ada perubahan kode setelahnya. Lanjut kelompok keuangan sesuai worklist 7–11; jangan ulangi Storage staging atau simulasi FK. Tindakan production memerlukan izin terpisah.
