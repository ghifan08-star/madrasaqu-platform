# Non-Critical Backlog

| Item | Status | Batas |
|---|---|---|
| Warning PostCSS `from` dan bundle frontend >500 kB | NOT TESTED perbaikan | Build tetap lulus; optimasi setelah release gate P1. |
| Pagination katalog taxonomy besar | NOT TESTED | Uji dataset besar dan batasi payload; tidak menambah provider. |
| Grant/revoke satuan dan metadata role + audit atomik | NOT TESTED | Operasi penggantian massal dan create awal sudah atomik; jalur satuan tetap backlog, evaluasi sebelum dipakai untuk mutasi kritis. |
| Copy/UI validasi, empty/error/loading state di halaman sekunder | NOT TESTED | Catat berdasarkan retest browser 56 halaman, bukan redesign. |
| SKU tanpa produk dan filter | EXPECTED BEHAVIOR pada schema saat ini | Keputusan business invariant owner tetap diperlukan sebelum mengubah logic. |
| Toggle fitur tampak bagi admin sekolah yang tidak boleh mengubah entitlement | NOT TESTED perbaikan UI | API menolak PUT (400) dan PG utuh; sembunyikan/nonaktifkan kontrol dengan penjelasan hanya setelah memeriksa kebijakan UI platform owner. |
| Dialog cakupan cabang menampilkan `Release QA null` | NOT TESTED perbaikan UI | Nama belakang null tergabung sebagai teks pada heading dialog; fungsi scope dan data PG tidak terpengaruh. |
| Pilihan tagihan pada form keringanan menampilkan label `Student` | NOT TESTED perbaikan UI | Pencarian nomor/nama dan penyimpanan WAIVER berhasil; label dropdown belum menyusun `first_name`/`last_name` dari proyeksi API. |
| Deskripsi Tag/Label | Belum didukung schema | Input lama memberi false success karena `user_tags`/`user_labels` tidak memiliki kolom deskripsi. Form kini hanya menampilkan atribut persisten; tambah metadata lewat migration additive hanya jika dibutuhkan produk. |
| Export Buku Audit | TIDAK ADA operasi existing | Browser dan route audit hanya menyediakan daftar/filter/detail; pagination kini lulus. Pertimbangkan export kelak bila dibutuhkan pelanggan, dengan scope permission yang sama. |
| Export katalog Rights | TIDAK ADA operasi existing | Browser memuat seluruh katalog saat ini dan pencarian/filter lulus. API hanya GET katalog dan scope; export dapat dipertimbangkan jika diperlukan pelanggan. |

Backlog tidak dapat dipakai untuk menurunkan status P1 pada daftar blocker. Program 07–12 tidak dimulai.
