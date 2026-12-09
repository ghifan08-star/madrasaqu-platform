# Program 03 — Handover Gabungan 03A–03D

Tanggal: 9 Desember 2026. Branch lokal: `codex/core-module-improvement`. Checkpoint dasar: `621a3d8`, `e240d6a`, `52631ee`, `aa7be16`; checkpoint final dicatat pada commit lokal terakhir. Tidak ada push, merge, deploy, akses database production, migrasi, atau grant permission.

## Ringkasan perubahan yang dipertahankan

- **03A Master Data & Academic Foundation:** menu Tahun Ajaran & Sesi Akademik kini terhubung ke modul aktif; class/section, subject groups, school settings, master siswa/staf, API dan RBAC existing dipertahankan. Tidak ada layar/schema duplikat yang dibuat.
- **03B Operational Workflow:** alur PPDB → siswa → login/penempatan rombel, guru → penugasan, siswa → tagihan eksplisit, dan kelas → presensi/nilai memakai pola existing. Bug password PPDB jalur memory diperbaiki: kata sandi yang disuplai diteruskan dan password kosong/lemah ditolak. Tidak ada otomatisasi transaksi/tagihan.
- **03C/03D:** sesi aktif bersumber dari record akademik tersimpan; dashboard role-aware dan mode operasional tidak mengarang grafik/transaksi. Mode Demo tetap memuat fixture ilustratif. Tidak ada pemindahan kelas, tagihan, atau status siswa saat periode berubah.
- **Portabilitas:** prinsip vendor independence dan daftar dependensi deployment ada di instruksi arsitektur/dokumen existing dari 03A; tidak ada perubahan hosting/infrastruktur batch ini.

## Periode akademik

`GET /academics/sessions/current` hanya mengembalikan record dengan `status=ACTIVE` dan `is_current=true`; record tidak dibuat atau diganti saat read. Mengubah bulan di pengaturan hanya menyimpan konfigurasi. Aktivasi tetap melalui `POST /academics/sessions/:id/set-current` dengan `academic_sessions.manage`. Riwayat tetap tersimpan. Siswa baru tanpa sesi aktif tidak otomatis mendapat sesi, kelas, tagihan, atau perubahan status; layanan profil menerima periode kosong sampai pengguna memberikan data yang sesuai. Tidak ada migrasi database.

Keputusan struktur semester terpisah dalam satu tahun ajaran masih terbuka. Jangan menambahkan model semester/periode kedua sebelum keputusan domain; siklus tanggal dari pengaturan tetap berguna untuk persiapan, bukan aktivasi.

## Dashboard dan batas data

- Kartu siswa dan guru menggunakan hasil `/users` yang dibatasi izin/scope; pemetaan pembayaran menerima kontrak snake_case dan camelCase.
- Nilai simulasi revenue bulanan, komposisi tagihan dan tren presensi hanya tampil di Mode Demo. Operasional menampilkan angka/API yang tersedia dan empty/status informatif untuk presensi serta PPDB.
- Tidak ada formula keuangan atau indikator baru. Filter API mengikuti school/branch aktif dari API client; filter periode untuk agregat dashboard belum disepakati/terbukti seragam.
- Siswa operasional tidak memanggil endpoint KPI users/fees dan hanya melihat sapaan serta status ketersediaan informasi pribadi. Shortcut admin disaring memakai permission existing. Endpoint API agregat tetap dilindungi guard Program 02; QA siswa dibuktikan dengan fixture dan tes login/permission, bukan data production.

Presensi/PPDB belum ditautkan ke KPI dashboard karena endpoint yang tersedia belum membuktikan gabungan filter periode, cabang dan permission scope yang konsisten. Tindakan berikutnya adalah data-lineage/API scope review terbatas, bukan membuat formula atau endpoint dashboard kedua.

## Verifikasi lokal

- `npm run build`: lulus TypeScript backend, TypeScript/Vite frontend. Warning PostCSS `from` dan chunk frontend >500 KB tetap muncul.
- `npm run test:backend`: lulus **291/291 test, 28 suites** ketika dijalankan dengan izin loopback/IPC lokal. Percobaan sandbox awal gagal memulai `tsx` karena IPC `EPERM`; tidak ada test yang gagal pada run berhasil.
- Tes sesi: hitung siklus tanggal tetap; read mempertahankan sesi aktif, tidak membuat periode mendatang, dan mengembalikan `null` untuk sekolah tanpa sesi. Tes fondasi akademik menguji penugasan sesi, histori enrollment, cabang/tenant, dan otorisasi.
- Tes login fiktif dari 03B: sebelum/sesudah penempatan rombel, School ID benar/salah, password salah, credential nonaktif, user nonaktif, role siswa tanpa hak administratif.
- Browser lokal: dashboard Mode Demo dan akun fixture siswa `MAK-ALH-001 / siswa.26271001` diuji pada Vite `127.0.0.1:5173` dengan backend in-memory. Mode Demo mempertahankan chart, contoh transaksi, shortcut dan pola UI/sidebar; siswa hanya melihat sapaan/status informasi, tanpa KPI, tabel transaksi atau shortcut admin. Tidak ada production database digunakan. Dashboard operasional untuk role non-siswa masih perlu diuji pada environment integration review.
- Tidak ada migrasi additive; migrasi 001–035 tidak diubah; tidak ada persyaratan environment baru.

## Pengguna, risiko, dan keputusan tertunda

- Periksa `siswa.26271001` pada production **secara baca-saja** oleh Antigravity saat integration review. Kasus production sebelumnya gagal pada lookup user/School ID sebelum verifikasi password; sumbernya belum dapat dipastikan (School ID QA, fixture production, atau relasi credential). Jangan mengubah auth atau membuat akun/credential production untuk mengatasi gejala.
- Risiko Program 02 yang wajib diselesaikan sebelum data pelanggan nyata: restore penuh Supabase/`supabase_vault` belum diverifikasi pada staging; paparan kredensial historis yang berpotensi memerlukan rotasi `JWT_SECRET` dan reset password akun non-demo. Tidak ada bukti akses pihak luar; ikuti runbook/owner approval.
- Kebutuhan keputusan: apakah satu tahun ajaran memiliki semester terpisah yang menjadi record; definisi/KPI dashboard, data lineage, period filter dan agregasi cabang; siapa yang boleh mengaktifkan periode tetap diatur oleh Dynamic RBAC yang ada.

## Integration review dan release

1. Review seluruh diff gabungan 03A–03D dan checkpoint commit; pastikan hanya file perubahan batch yang disetujui.
2. Uji adapter PostgreSQL/Supabase pada staging aman; khususnya settings academic, GET no-side-effect, activate/revoke role, tenant dan branch scope.
3. QA browser role Super Admin, School Director/Admin, Branch Admin, Teacher, Student; pastikan siswa tidak meminta data agregat administratif dan tidak melihat shortcut tanpa permission.
4. Lakukan pemeriksaan akun `siswa.26271001` secara baca-saja dengan school identifier yang benar, tanpa membuka database production dari Codex.
5. Tutup gate restore penuh, rotasi credential yang diwajibkan owner, dan assignment Dynamic RBAC melalui runbook Program 02. Antigravity melanjutkan release hanya setelah persetujuan owner.

Tidak ada instruksi untuk push, merge, atau deploy dari checkpoint lokal ini.
