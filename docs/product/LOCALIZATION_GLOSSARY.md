# Glosarium Tampilan Madrasaqu

| Konteks | Istilah tampilan yang disarankan | Catatan |
| --- | --- | --- |
| Student / learner | Siswa | Pertahankan `STUDENT` sebagai enum internal. |
| Parent / guardian | Orang Tua / Wali | Pilih menurut hubungan yang dimaksud. |
| Staff / employee | Pegawai | Guru tetap Guru. |
| School / institution | Sekolah / Lembaga | Gunakan nama resmi tenant sebagai data. |
| Branch / campus | Cabang / Kampus | Ikuti cakupan data yang sebenarnya. |
| Academic session/year | Sesi Akademik / Tahun Ajaran | Jangan ubah ID sesi. |
| Class / section | Kelas / Rombel | Rombel bila bermakna kelompok belajar. |
| Admission / enrollment | Penerimaan / Pendaftaran | `PPDB` bila konteks penerimaan siswa baru. |
| Fee / dues | Tagihan / Iuran | Pilih menurut domain, bukan terjemahan seragam. |
| Payment / receipt | Pembayaran / Bukti Pembayaran | Jangan mengubah nominal/rekonsiliasi. |
| Exam / marks | Ujian / Nilai | Skala nilai tetap mengikuti konfigurasi. |
| Attendance | Kehadiran | Status kode tetap internal. |
| Inventory / stock | Persediaan / Stok | `SKU` dapat dipertahankan sebagai kode. |
| Asset | Aset | Pergerakan aset berbeda dari stok. |
| Library issue / return | Peminjaman / Pengembalian | Nomor inventaris buku tetap data. |
| Subscription / plan | Langganan / Paket | `Basic`, `Pro` adalah nama paket. |
| Permission / role | Izin / Peran | Kode permission dan role tidak diterjemahkan. |
| Audit trail | Jejak Audit | Tidak mengganti log teknis. |
| Demo mode | Mode Demo | Terpisah dari tenant non-Demo. |

Gunakan kapitalisasi kalimat untuk judul biasa, bukan semua kata berhuruf awal besar. Pertahankan nama orang, alamat, dan sekolah sesuai data asli walaupun bukan contoh Indonesia.
