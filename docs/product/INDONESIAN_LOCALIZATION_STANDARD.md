# Standar Lokalisasi Indonesia Madrasaqu

Status: baseline pengembangan lokal, 10 Desember 2026. Berlaku untuk teks yang ditampilkan kepada pengguna; identifier API, kode permission, nilai enum, dan data yang sudah tersimpan tetap mengikuti kontrak teknisnya.

## Bahasa dan identitas

- Gunakan Bahasa Indonesia yang ringkas, wajar, dan konsisten untuk menu, judul, tombol, label, bantuan, status, validasi, notifikasi, dokumen, dan aksesibilitas. Nama produk **Madrasaqu**, nama paket, dan istilah teknis yang lazim boleh dipertahankan bila jelas.
- Gunakan **Siswa**, **Orang Tua**, **Guru**, **Pegawai**, **Sekolah**, **Cabang**, **Kelas/Rombel**, **Tahun Ajaran**, dan **Sesi Akademik** sesuai konteks. Jangan mengubah kode role/permission untuk menerjemahkan tampilannya.
- Placeholder adalah contoh, bukan nilai awal yang akan disimpan. Gunakan contoh fiktif Indonesia seperti `Ahmad Fauzan`, `Madrasah Al-Hikmah`, `Jl. Diponegoro No. 15, Semarang`, `081234567890`, `50241`, dan `Rp 1.000.000`. Label yang terlihat harus tetap ada; jangan mengandalkan placeholder sebagai label.
- Mode Demo tetap simulasi terpisah. Sekolah fiktif non-Demo mengikuti aturan tenant, izin, dan PostgreSQL yang sama seperti pelanggan.

## Format

- Mata uang sekolah bersumber dari konfigurasi sekolah. Untuk IDR, gunakan `id-ID`, simbol `Rp` dan pemisah spasi tak putus (`U+00A0`) pada tampilan, tanpa mengubah nilai uang yang tersimpan. Mata uang sekolah yang memang disimpan sebagai INR/USD tidak boleh dipaksa menjadi IDR.
- Tanggal `YYYY-MM-DD` adalah tanggal kalender, bukan instant UTC yang digeser ke zona pengguna. Gunakan `formatIndonesianDate` untuk tampilan tanggal saja; formulir dan API tetap mengirim format kontraknya. Timestamp membutuhkan kebijakan zona waktu sekolah yang terpisah. Jangan menganggap WIB berlaku untuk seluruh Indonesia.
- Nomor telepon contoh memakai `08...` atau `+62...`; jangan otomatis mengubah nomor tersimpan, validasi, atau dial code tanpa kebijakan migrasi. Simpan data asli dan pisahkan format tampilan.
- Import/export mempertahankan header, kode, tipe data, dan struktur template yang menjadi kontrak. Terjemahkan instruksi serta contoh yang aman secara terarah; uji round trip sebelum mengubah header.

## Batas perubahan

- Teks tampilan dan placeholder aman dapat diperbaiki langsung. Format yang menyentuh currency/date/phone harus punya tes nilai ekstrem, zona waktu, dan data historis.
- Default provisioning sekolah/siswa, pilihan kurikulum/ujian, kalkulasi pajak, timezone, seed yang mengikat relasi, autentikasi, RBAC, entitlement, scope cabang, dan perubahan schema adalah perubahan perilaku. Catat dan minta keputusan owner dalam pekerjaan terpisah.
- Jangan menimpa data ALFALAH atau tenant lain, mengubah migrasi historis, memberi role grant baru, memakai database production untuk pengujian, atau menyamakan data Demo dengan bukti persistence.

Lihat [Glosarium](LOCALIZATION_GLOSSARY.md), [Register audit](LOCALIZATION_AUDIT_REGISTER.md), dan [Matriks cakupan](LOCALIZATION_COVERAGE_MATRIX.md).
