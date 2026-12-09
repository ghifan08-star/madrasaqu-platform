# Handover Program 05B — Adaptive Workspace

Tanggal 9 Desember 2026. Branch `codex/smart-adaptive-workspace`, parent checkpoint 05A `9e044ab`. Semua QA memakai fixture fiktif dan PostgreSQL lokal terisolasi `127.0.0.1:55433/madrasaqu_05a_test` dengan migrasi existing 001–040. Tidak ada push, merge, deployment, akses database production, migrasi, endpoint preferensi, dependency, PWA, atau layanan berbayar.

## Penutupan QA 05A

- Browser non-Demo melalui frontend lokal dan backend Express/PostgreSQL lokal: School Director menemukan siswa tenant sendiri lewat Global Search, membuka direktori terfilter, form staf melalui Quick Action, Smart Import siswa, dan School Setup Wizard. Smart Import dan Wizard diuji sampai tampilan/akses workflow, tanpa menyimpan data baru. Bukti screenshot ada di `docs/qa/05b/`.
- Student fixture lokal sebelumnya gagal login dengan `Unauthorized branch location` walau `student_academic_enrollments` valid (`ENROLLED`, sekolah dan cabang cocok). Penyebabnya bug aplikasi: pemeriksaan placement memanggil `findEnrollments` yang tidak membaca PostgreSQL pada jalur ini dan jatuh ke memori. `hasActiveStudentPlacement` sekarang memakai query PostgreSQL scoped `school_id`/`student_user_id`/`location_id`, status `ENROLLED`, `deleted_at IS NULL`, `LIMIT 1`; adapter lain tetap memakai fungsi existing. Login Student fiktif kini HTTP 200 dan browser berhasil. Tidak ada privilege baru atau perubahan aturan auth.
- Super Admin global fiktif dibuat hanya di QA lokal. Login HTTP 200 dan browser menunjukkan portal platform. Palette platform tidak lagi menawarkan aksi staf tanpa konteks sekolah. Student hanya melihat dasbor, tidak mendapat aksi operasional maupun hasil pencarian siswa. Verifikasi tenant/cabang HTTP dari 05A tetap berlaku; browser 05B menggunakan tenant A. Browser lintas tenant B dan Branch Admin/Teacher belum diulang.

## Implementasi 05B

- `AppShell` menyimpan `automatic`/`desktop`/`mobile` di `localStorage` dengan kunci environment, school ID, dan user ID. Nilai baru default `automatic`; pergantian akun memuat kunci masing-masing. Automatic memakai ambang 1024 px, Mobile dapat dipilih juga pada desktop, Desktop dapat dipilih pada HP dan memiliki tombol kembali ke Mobile.
- Desktop mempertahankan sidebar flex push collapsed 76 px/expanded 256 px, hover/toggle, tab, Header dan desain existing. Pada layar sempit dengan Desktop Mode sidebar mulai collapsed agar area kerja tetap tersedia. Mobile memakai drawer, bilah navigasi bawah Beranda/Cari/Favorit/Menu, header dua baris, ruang aman bawah, dan target sentuh. Beranda Super Admin mengarah ke portal platform. Semua modul tetap memakai source dan permission existing.
- Data siswa/staf memakai region tabel dengan nama aksesibel dan scroll horizontal lokal. Modul padat diberi saran Desktop Mode tanpa menonaktifkan fungsi. Tidak ada perubahan business logic modul, API, schema, atau portal siswa/orang tua.
- Source berubah: `packages/frontend/src/components/layout/{AppShell,Header,Sidebar,WorkspacePalette}.tsx`, `packages/frontend/src/index.css`, tabel di `modules/{students/StudentsMasterModule,staff/StaffMasterModule}.tsx`; perbaikan PostgreSQL terarah di `packages/backend/src/repositories/academic.repository.ts` dan pemanggil `services/auth.service.ts`.

## Verifikasi

| Check | Bukti | Batas |
|---|---|---|
| Build/regresi | `npm run build` lulus frontend/backend; `npm run test:backend` lulus 306/306, 28 suite. `git diff --check` bersih. | Peringatan PostCSS dan chunk besar existing tetap ada. |
| Viewport/mode | Browser 390×844 HP, 768×1024 tablet, 1280×800 desktop. Automatic memilih Mobile pada HP/tablet dan Desktop pada desktop. Manual Mobile/Desktop berhasil, preferensi Director bertahan sesudah refresh dan setelah berganti ke Student/Super Admin lalu login lagi. Student/Super Admin mendapat default Automatic sendiri. | Mode lintas tenant B dibuktikan struktur kunci, belum diuji login browser B. Ukuran 320 px dan pembaca layar belum diuji. |
| Navigasi/modul | Drawer dan bilah bawah Mobile, palette, Quick Action staf, Favorites setelah refresh, pencarian siswa PostgreSQL aktual, dasbor, tabel siswa/staf, presensi siswa, tingkat kelas, loket SPP, Smart Import siswa, dan School Setup Wizard terbuka. Pada 390/768/1280 px tidak ditemukan overflow horizontal halaman; tabel siswa 880 px bergulir dalam region 311 px. | Presensi tidak disimpan; finance tidak ditransaksikan. Bulk Edit, jadwal, Role & Rights, seluruh form panjang, serta portal orang tua belum diuji browser per alur. |
| Role/permission | Browser School Director, Student, Super Admin global; Student tidak mendapat hasil data sekolah. Super Admin portal platform, tanpa quick action staf saat tidak ada sekolah aktif. | Branch Admin dan Teacher tetap berdasarkan HTTP QA 05A; bukan browser QA 05B. |

Screenshot QA tanpa kredensial/token: `desktop-director.jpg`, `mobile-director.jpg`, `mobile-search-nondemo.jpg`, `mobile-students.jpg`, `mobile-staff-form.jpg`, `mobile-attendance.jpg`, `mobile-academic.jpg`, `mobile-fees.jpg`, `mobile-smart-import.jpg`, `mobile-school-setup.jpg`, `mobile-student-permission.jpg`, `tablet-superadmin.jpg`, `desktop-superadmin.jpg` di `docs/qa/05b/`.

## Resource dan lanjut 05C

Mode, navigasi ringkas, dan preferensi seluruhnya berjalan di frontend. Tidak ada request backend saat mengganti mode. QA memakai backend dan PostgreSQL lokal; tidak ada metrik hosting production baru. Layout untuk tabel kompleks tetap bergantung pada scroll lokal dan Desktop Mode. Sebelum integrasi gabungan, Antigravity perlu meninjau perbaikan placement PostgreSQL serta QA residual 320 px, browser tenant B/Branch Admin/Teacher, alur modul kompleks, dan aksesibilitas pembaca layar. 05C baru mencakup PWA, final testing dan handover; belum dikerjakan di checkpoint ini.
