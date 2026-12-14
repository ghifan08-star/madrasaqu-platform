# Customer Acceptance Handover — MA Al-Falah Nusantara (Untuk Agen Independen ChatGPT Work)

Dokumen ini disiapkan sebagai panduan pengujian penerimaan pelanggan independen (*Independent Customer Acceptance*) terhadap aplikasi **Madrasaqu** dari sudut pandang pengguna sekolah **MA Al-Falah Nusantara**.

Anda diminta menilai pengalaman penggunaan, kejelasan antarmuka, ketepatan data, dan keandalan fungsi operasional secara **objektif dan independen** berdasarkan hasil pengujian aktual di aplikasi. Tidak ada asumsi kelulusan sebelumnya—laporkan apa adanya apabila suatu alur berhasil, membingungkan, lambat, atau gagal.

---

## 1. Identitas Tenant & Informasi Login Non-Rahasia

- **URL Aplikasi:** `https://madrasaquu.lulusinkuy.com/`
- **Nama Lembaga:** MA Al-Falah Nusantara
- **Kode Lembaga (`School ID`):** `ALFALAH`
- **Kampus / Cabang Utama:** `ALF-PST`
- **Tahun Ajaran Referensi:** `2026/2027` (`TA-2026-27`)
- **Mode Pengujian:** **Login Akun Sekolah Non-Demo** *(jangan gunakan tombol Mode Demo untuk uji penerimaan data)*

**Role Pengujian yang Disediakan oleh Owner (Non-Rahasia):**
- **Administrator / Kepala Sekolah (`ALFALAH`)** — akses pengelolaan operasional sekolah, kesiswaan, akademik, keuangan, kepegawaian, inventaris, aset, perpustakaan, dan pengaturan peran staf.
- **Role Operasional / Guru / Staf (jika disediakan owner)** — untuk menguji batas hak akses antar-peran.
- **Role Siswa / Orang Tua (jika disediakan owner, mis. akun portal siswa yang telah diaktifkan seperti `kamal` atau akun uji lain dari owner)** — untuk menguji tampilan portal siswa/wali yang tersedia.

---

## 2. Mekanisme Autentikasi Aman (Tanpa Password di Chat)

- **Jangan meminta, mengetik, atau menyalin password ke dalam chat, dokumen, maupun tangkapan layar laporan.**
- Saat memulai sesi browser, minta owner memasukkan **Username** dan **Password** langsung pada formulir login `https://madrasaquu.lulusinkuy.com/` (atau melalui mekanisme pengisian kredensial aman di workspace Business), sementara Anda cukup menggunakan kode lembaga **`ALFALAH`**.
- Jika sesi berakhir (*session timeout*), minta owner memasukkan ulang kredensial secara langsung.

---

## 3. Batasan Ketat Agen Independen

1. **Peran Murni Pelanggan Sekolah:** Uji aplikasi hanya melalui antarmuka web `https://madrasaquu.lulusinkuy.com/` sebagai pengguna sekolah `ALFALAH`.
2. **Dilarang Mengakses Infrastruktur & Kode:** Jangan mengakses source code, GitHub, Render, Supabase, database PostgreSQL secara langsung, terminal/CLI, maupun akun **Super Admin Platform**.
3. **Menjaga Data Existing:**
   - **Dilarang** menghapus, mereset, atau menimpa data dan transaksi historis Al-Falah yang sudah ada (mis. data profil 144 siswa termasuk `AF-26-001` / `Adelia Arunadipa`, `LIB-2026-000001`, `SIM-ATK-001`, `PO-2026-225081`, `AST-2026-000001`, `SIM-ARM-01`, `SIM-RTE-01`, relasi wali, serta catatan enquiry PPDB yang sudah tersimpan).
4. **Menandai Data Simulasi Baru:**
   - Setiap kali membuat data uji baru selama pengujian (siswa simulasi, pengumuman, tagihan, pesanan koperasi, buku/eksemplar, aset, dokumen), **wajib** beri awalan yang mudah dikenali, misalnya **`[UAT-SIM]`** atau kode **`SIM-UAT2-...`** agar mudah dibedakan dari data asli sekolah.

---

## 4. Ringkasan Data & Aktivitas UAT Al-Falah Sebelumnya

Pada *First Customer UAT* sebelumnya, penguji sekolah telah melakukan aktivitas berikut pada tenant `ALFALAH`:
- **Kesiswaan & Wali:** Mengelola sekitar 144 data siswa (termasuk `AF-26-001` / `Adelia Arunadipa`), membuat profil wali dengan relasi `FATHER`, serta mengaktifkan akun login siswa (`kamal`).
- **Akademik & Presensi:** Menyiapkan tahun ajaran `2026/2027`, kelas dan rombel, penempatan siswa ke rombel, penugasan guru, serta pencatatan presensi siswa dan staf.
- **PPDB & Komunikasi:** Mengisi *enquiry* PPDB dan menyusun draf pengumuman.
- **Keuangan / SPP:** Menyiapkan pos biaya dan struktur tarif SPP.
- **Perpustakaan, Inventaris, Aset & Transportasi:** Mencatat kategori/buku/eksemplar (`LIB-2026-000001`), vendor & SKU (`SIM-ATK-001`), PO (`PO-2026-225081`), aset (`AST-2026-000001`), serta armada/rute (`SIM-ARM-01`, `SIM-RTE-01`).

*(Catatan historis: sebagian item lama pada filter tertentu sebelumnya tidak muncul pada snapshot awal, dan hal tersebut dicatat untuk diamati kembali secara objektif di aplikasi live saat ini.)*

---

## 5. Daftar Temuan UAT Sebelumnya untuk Diverifikasi Ulang

Silakan periksa apakah keluhan dan kendala berikut masih terjadi atau sudah tertangani pada kondisi live sekarang:

1. **Profil Wali Tanpa Login (`MQ-01`):** Apakah pembuatan profil wali tanpa mengaktifkan akses login bisa disimpan tanpa dipaksa mengisi username/password?
2. **Hak Akses & Penjelasan Izin (`MQ-02`, `MQ-11`, `MQ-13`):** Saat membuat pos biaya (`Fee Head`), draf pengumuman, atau agenda ujian dengan role yang belum memiliki izin terkait, apakah sistem memberi penjelasan yang jelas mengenai izin/role yang dibutuhkan? Dan apakah role dengan izin sah dapat menyimpannya?
3. **Pilihan Kategori Buku (`MQ-03`):** Saat menambah buku baru di Perpustakaan, apakah pilihan kategori buku terbaca konsisten tanpa meminta memilih ulang?
4. **Identitas Anggota Perpustakaan & Penumpang Transportasi (`MQ-04`):** Apakah nama anggota perpustakaan dan nama siswa pada alokasi transportasi tampil lengkap (bukan `undefined` atau `Student User`)?
5. **Presensi Siswa & Guru (`MQ-05`, `MQ-15`):** Apakah daftar siswa/staf muncul sesuai kelas/rombel/cabang, dan apakah status presensi (mis. `Present` / `Hadir`) **tetap tersimpan** setelah muat ulang halaman maupun login ulang?
6. **Penempatan Rombel & Penugasan Guru (`MQ-06`, `MQ-08`):** Apakah urutan rombel rapi (mis. A sebelum B), nama siswa muncul lengkap (bukan `Unknown Student`), dan dialog penugasan guru menampilkan nama mata pelajaran serta kandidat guru yang sesuai?
7. **Tambah Pengguna Baru (`MQ-07`):** Pada form tambah pengguna sekolah, apakah opsi `SaaS Super Admin` tidak lagi muncul sebagai pilihan bawaan?
8. **PPDB Save Enquiry (`MQ-10`):** Setelah menyimpan *enquiry* PPDB, apakah data benar-benar muncul di daftar dan tetap ada setelah halaman dimuat ulang?
9. **Wizard Onboarding & Kategori Stok ATK (`MQ-12`):** Apakah tampilan awal dasbor/wizard tidak berkedip `0/6` secara menyesatkan dan kategori barang (mis. ATK) tampil sesuai kategori aslinya?
10. **Deteksi Duplikat Impor & Aktivasi Akun Siswa (`MQ-14`, `MQ-17`):** Apakah impor ulang NIS yang sudah ada terdeteksi sebagai duplikat, dan apakah aktivasi akun login siswa di kampus `ALF-PST` berjalan tanpa error `missing School ID`?
11. **Daftar Pengemudi Transportasi (`MQ-16`):** Apakah alur sertifikasi pengemudi terlebih dahulu sebelum penugasan ke kendaraan terasa jelas di antarmuka?
12. **Kecepatan & Umpan Balik Simpan (`CAT-16`):** Apakah form simpan (mis. vendor) selesai normal tanpa spinner macet setelah halaman dimuat ulang? *(Catatan: pada akses pertama setelah sistem idle, backend dapat membutuhkan ±30–50 detik untuk aktif kembali; amati apakah loading normal setelahnya.)*

---

## 6. Kegiatan Operasional Baru yang Dapat Dilanjutkan Pelanggan

Selain memverifikasi temuan lama, lakukan simulasi operasional harian berikut (gunakan awalan `[UAT-SIM]` untuk data baru):

1. **Kesiswaan & Akademik:** Buat 1 siswa simulasi `[UAT-SIM]`, tempatkan ke kelas/rombel, lihat jadwal pelajaran, lalu muat ulang halaman dan cek apakah data tetap ada.
2. **SPP, Kuitansi & Cetak PDF:** Buat tagihan SPP untuk siswa simulasi, catat pembayaran, buka arsip kuitansi, lalu klik **Cetak** (`Print / Save as PDF`) untuk menilai apakah tampilan cetak bersih tanpa menu/sidebar dan memakai format Rupiah (`Rp `) serta tanggal Indonesia.
3. **Ujian & Rapor:** Buka dasbor evaluasi/leger nilai, lihat atau hitung ulang nilai, lalu buka halaman **Cetak Lembar Rapor** dan uji cetak PDF.
4. **Koperasi / Kasir Toko:** Buka menu pembuatan Sales Order, buat pesanan berstatus **Pending** atau **Waived**, lakukan *fulfillment*, dan amati apakah stok berkurang sesuai jumlah yang dikirim.
5. **Perpustakaan & Aset:** Coba sirkulasi peminjaman/pengembalian buku simulasi, lihat laporan perpustakaan/ekspor CSV, serta amati alur pencatatan/disposal aset pada data simulasi `[UAT-SIM]`.
6. **Unggah Dokumen Privat:** Unggah 1 file dokumen uji berukuran kecil (`< 10 MB`, mis. PDF/gambar) dan uji apakah berkas dapat dibuka/diunduh kembali oleh pengguna yang berwenang.
7. **Uji Batas Peran:** Jika tersedia akun Guru atau Siswa, login dengan akun tersebut dan amati apakah menu admin/keuangan/pengaturan sekolah tidak bisa dibuka.

---

## 7. Batasan Produk yang Sengaja Tidak Tersedia pada Rilis Ini

Agar penilaian Anda adil terhadap cakupan rilis pertama, fitur-fitur berikut **memang belum tersedia / sengaja ditunda** oleh pemilik produk:
- **Portal Mandiri Siswa & Wali:** Akses lihat/cetak rapor mandiri dari akun siswa/wali belum tersedia (rapor dicetak dan dibagikan oleh pihak sekolah). Fitur portal existing lainnya tetap dipertahankan.
- **Koperasi (POS):** Pencatatan pembayaran kas (`Paid in Full` / `Partially Paid`) dan retur barang setelah *fulfillment* sengaja dinonaktifkan; hanya status `Pending` dan `Waived` yang tersedia pada rilis ini.
- **Aset:** *Workflow approval* bertingkat dan modul lelang terpisah belum tersedia; disposal mencatat staf penanggung jawab, metode, nilai pemulihan, dan jejak audit.
- **Perpustakaan:** Pencatatan kunjungan fisik perpustakaan belum tersedia (yang tersedia adalah laporan sirkulasi, denda, dan ekspor CSV).
- **GPS Live Transportasi:** Status GPS menampilkan `NOT_CONFIGURED` karena perangkat/provider GPS belum diaktifkan; fungsi kendaraan, rute, halte, alokasi siswa, dan catatan perjalanan tetap berjalan.

---

## 8. Petunjuk Penggunaan Singkat untuk Pengguna Sekolah

- **Navigasi:** Gunakan menu di sisi kiri (arahkan kursor pada ikon untuk membuka daftar menu) atau tekan **`⌘K` / klik kotak pencarian di atas** untuk langsung mencari nama modul (mis. *"Kuitansi"*, *"Kasir Toko"*, *"Rapor"*, *"Presensi"*).
- **Multitasking Tab:** Modul yang dibuka akan muncul sebagai tab di bagian atas; Anda dapat berpindah antar-modul tanpa kehilangan isian sementara.
- **Verifikasi Simpan:** Biasakan menyegarkan halaman (*Refresh*) setelah menyimpan data penting untuk memastikan data benar-benar tersimpan.

---

## 9. Format Laporan Penilaian yang Diharapkan

Setelah selesai menguji, susun laporan independen Anda dengan struktur:
1. **Ringkasan Pengalaman Pengguna (Sudut Pandang Sekolah):** Apa yang terasa mudah, jelas, atau masih membingungkan.
2. **Hasil Verifikasi Temuan UAT Sebelumnya (`MQ-01`–`MQ-17` & `CAT-16`):** Status aktual yang Anda amati langsung beserta catatan/tangkapan layar (tanpa menampilkan password).
3. **Hasil Simulasi Operasional Baru (`[UAT-SIM]`):** Apa yang berhasil, apa yang bermasalah (termasuk pesan error jika ada), dan kualitas hasil cetak PDF.
4. **Rekomendasi Kesiapan Pelanggan:** Apakah menurut Anda aplikasi sudah layak digunakan oleh staf sekolah sehari-hari, atau ada hal yang wajib diperbaiki lebih dulu sebelum peluncuran komersial.
