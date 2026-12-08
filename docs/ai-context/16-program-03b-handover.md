# Program 03B — Operational Workflow & Module Integration

Tanggal: 9 Desember 2026. Branch: `codex/core-module-improvement`, di atas checkpoint 03A `621a3d8` dan `e240d6a`. Tidak ada push, merge, deploy, akses database production, atau perubahan migrasi 001–035.

## Workflow existing yang dipertahankan

- PPDB → siswa: `admissionsService.convertApplicationToStudent` membuat user, profil, relasi aplikasi, dan enrollment jika rombel dipilih. Jalur cloud memakai RPC 033 atomik; memory memakai transaksi rollback.
- Siswa → rombel: `academicService.assignStudentToClass` memeriksa permission, scope cabang, class-section, lalu memperbarui profil dan riwayat enrollment. Siswa diterima dapat login sebelum rombel tanpa membership administratif.
- Guru → mengajar: assignment terikat sesi, cabang, kelas, rombel, dan mapel melalui API akademik existing.
- Siswa → tagihan: `feesService.generateDemands` memilih enrollment aktif dan struktur biaya; tagihan tetap dibuat lewat tindakan eksplisit dan pencegahan duplikasi. Tidak ada otomasi baru.
- Kelas → presensi/nilai: roster presensi dan entry nilai membaca enrollment akademik, dengan pengecekan konteks yang ada.

## Bug yang diperbaiki

Konversi PPDB pada jalur memory meneruskan `create_login_access` tetapi tidak meneruskan kata sandi ke `peopleService.createStudent`. Layanan kemudian memakai fallback password. Sekarang konversi meneruskan kata sandi yang disuplai, menolak kosong/kurang dari 12 karakter sebelum membuat user, dan layanan siswa menolak pembuatan login tanpa kata sandi minimal 6 karakter sesuai kontrak endpoint master siswa. Tidak ada password baru yang di-hardcode dan tidak ada grant permission baru.

Tes lokal dengan fixture fiktif memverifikasi login setelah konversi sebelum rombel, penempatan rombel lalu login kembali, School ID salah, kata sandi salah, credential disabled, user inactive, serta tidak adanya permission administratif. QA browser lokal membuktikan siswa hasil konversi bisa login sebelum rombel dan sidebar hanya menampilkan Dasbor. Dasbor masih menampilkan KPI ilustratif serta tombol cepat operasional untuk siswa; tombol tersebut bukan grant backend, tetapi perlu review UX/permission sebelum release gabungan agar tidak membingungkan siswa.

## Konflik sesi akademik yang menunggu keputusan

`GET /academics/sessions/current` memakai `academicService.getCurrentSession`, yang menghitung periode dari bulan pada pengaturan dan dapat **membuat atau mengaktifkan** sesi saat dibaca oleh pengguna berizin `academic_sessions.view`. `PUT /config/settings/academic-session` juga memanggil fungsi tersebut setelah menyimpan bulan, sedangkan `POST /academics/sessions/:id/set-current` melakukan aktivasi manual dengan `academic_sessions.manage`. Dengan demikian sesi hasil aktivasi manual dapat diganti oleh pembacaan berikutnya; pengaturan juga berpotensi mengaktifkan periode tanpa permission `academic_sessions.manage`. Selain itu `getAcademicSessionSettings` membaca `school_settings` dari adapter memory, sehingga konsistensi cloud perlu diuji. Perilaku utama ini **belum diubah**. Antigravity dan owner perlu menetapkan kapan persiapan menjadi aktivasi, sumber current yang otoritatif, dan cara menjaga riwayat tanpa memindahkan kelas/tagihan/status siswa secara otomatis.

## Verifikasi dan release gabungan

Build frontend/backend lulus (warning PostCSS dan chunk Vite existing). Tes terarah PPDB/login/rollback/security lulus 22/22 sebelum tes negatif tambahan; suite standar `npm run test:backend` sesudah tambahan lulus **290/290, 28 suites** dengan izin IPC/loopback lokal. QA browser memakai server memory di loopback; bukan bukti Supabase/production. Perubahan 03A (navigasi Tahun Ajaran) dan 03B siap untuk review integrasi Antigravity setelah keputusan sesi serta pemeriksaan UX siswa. Pemeriksaan `siswa.26271001` production tetap milik Antigravity secara baca-saja. Risiko residual Program 02 tentang restore penuh dan keamanan kredensial tetap berlaku sebelum pelanggan nyata.
