# Handover Program 05A — Smart Workspace

> Pembaruan QA sesudah checkpoint ini dicatat di [`22-program-05b-handover.md`](22-program-05b-handover.md). Bagian batas di bawah merekam keadaan saat commit 05A dibuat.

Tanggal 9 Desember 2026. Branch `codex/smart-adaptive-workspace` dibuat dari `main`/`origin/main` commit `b5cb8ec`. Program 01–04 sudah live menurut handover 20. Tidak ada push, merge, deploy, akses/mutasi database production, migrasi baru, provider berbayar, atau perubahan 05B/05C. Perubahan dokumentasi dan file untracked owner yang sudah ada sebelum 05A dipertahankan.

## Fitur dan keputusan teknis

- Header membuka satu Command Palette lewat tombol, Cmd+K atau Ctrl+K. Sidebar tetap memakai flex push layout 76/256 px; palette mengambil daftar modul langsung dari kategori/sidebar dan filter `usePermission`, termasuk mode platform Super Admin. Tidak ada katalog navigasi paralel. Dialog native mendukung fokus, panah, Enter, Escape, label, serta guard IME.
- Palette mencari modul dan tindakan di frontend. Tindakan hanya membuka modul/form existing; pilihan tidak menulis data. Form siswa/staf dan import siswa/staf dibuka melalui parameter tab dan event untuk tab yang sudah ada. Presensi, pembayaran, dan laporan membuka halaman existing sesuai izin backend yang relevan.
- Pencarian orang memakai `GET /api/v1/people/search?q=...&kind=students|staff&page=1..20`. Endpoint baru di `people.routes.ts` memakai auth, tenant middleware, `users.view`, scope permission, tenant dari sesi, dan query PostgreSQL dengan `LIMIT 8` per kategori. Hanya `id`, nama, dan nomor induk/kode pegawai dikirim. Dua karakter minimum, 80 maksimum, debounce 300 ms, pagination lewat “Tampilkan hasil berikutnya”, hasil stale diabaikan, loading/empty/error dan retry tersedia. Hasil orang membuka modul existing dengan filter nama, tanpa data pribadi disimpan di preferensi.
- Favorit dan kunjungan terakhir memakai ID modul saja di `localStorage`, dengan kunci yang mencakup `import.meta.env.MODE`, `school_id`, dan `user_id`. Item disaring ulang terhadap menu yang tersedia pada setiap render. Mode Demo memakai fixture lokal dan bukan bukti izin/persistence database.
- File source utama: `packages/frontend/src/components/layout/{Header,Sidebar,WorkspacePalette}.tsx`, `packages/frontend/src/modules/{students/StudentsMasterModule,staff/StaffMasterModule}.tsx`, `packages/frontend/src/demo/demoSandbox.ts`, `packages/frontend/src/index.css`, `packages/backend/src/routes/people.routes.ts`; tes baru `packages/backend/tests/workspace-search.test.ts`. Tidak ada perubahan migrasi 001–040 atau kontrak endpoint lama.

## Bukti verifikasi dan batasnya

| Lapisan | Hasil | Batas |
|---|---|---|
| Build | `npm run build` lulus frontend/backend; peringatan PostCSS dan chunk besar existing tetap muncul. | Belum benchmark perangkat lambat. |
| Regresi backend | `NODE_ENV=test node --import tsx --test tests/**/*.test.ts`: 306/306 lulus, 28 suite; tes endpoint baru 1/1. `npm run test:backend` dicoba tetapi `tsx` IPC diblokir sandbox sebelum tes berjalan. | Runner ekuivalen, bukan skrip npm persis. |
| PostgreSQL lokal non-Demo | Cluster sementara `127.0.0.1:55433/madrasaqu_05a_test`, 40 migrasi existing terpasang, dua tenant dan akun fiktif. Director tenant A/B masing-masing menemukan satu siswa sendiri; staf tenant lain kosong. Input satu karakter 400, tenant silang 403, header cabang lintas tenant 403. Proyeksi respons hanya 3 field. Branch Admin `ONE_LOCATION` dan Teacher `ASSIGNED_CLASSES` mendapat hasil kosong untuk siswa di luar scope; Director `ALL_LOCATIONS` mendapat satu hasil. `EXPLAIN ANALYZE` untuk pencarian siswa pada fixture lokal menunjukkan execution 0,252 ms. | Dataset fixture sangat kecil; bukan benchmark hosting/Supabase. Student fixture lokal gagal login `Unauthorized branch location` meski enrollment dibuat; role Student pada jalur ini belum terverifikasi. Login production Student dari handover 20 tidak dipakai untuk QA 05A. |
| Browser Demo | Palette tombol/Cmd+K, hasil modul dan orang, panah+Enter, quick action tambah siswa membuka form existing, favorit bertahan sesudah refresh, dan hasil guru membuka direktori terfilter satu record teramati. Screenshot diambil selama sesi QA, tetapi alat browser saat ini tidak menyediakan penyimpanan langsung ke file repo; artefak screenshot belum tersimpan di `docs/qa/05a/`. | Demo adalah simulasi. Belum browser QA non-Demo, pemisahan preferensi dua akun/tenant melalui login browser, mobile, dan pemeriksaan pembaca layar. |

## Resource dan risiko residual

- Search modul/tindakan/favorit tidak meminta backend. Query data menghasilkan maksimal dua GET setelah input menetap 300 ms; setiap kategori `LIMIT 8`, halaman maksimum 20, tanpa download seluruh sekolah. Tidak ada Redis/search engine/AI/worker/biaya baru. Query PostgreSQL menggunakan filter `school_id`, nama/kode dan scope cabang; indeks tambahan belum dipakai. Pada sekolah besar, pencarian substring `ILIKE` perlu benchmark `EXPLAIN ANALYZE` dan kemungkinan index additive sebelum pilot.
- Endpoint mengembalikan 200 dengan array kosong pada scope yang tidak tercakup; tidak mengungkap data. Pagination dibatasi hingga 20 halaman untuk mencegah penelusuran tak terbatas.
- Form quick action pada tab existing diuji secara source/build dan perlu QA browser ulang khusus empat form/import. Login ulang, Smart Import, School Setup Wizard, peran Super Admin non-Demo, dan isolasi preferensi lintas akun belum diuji browser pada checkpoint ini. Screenshot yang diwajibkan belum tersimpan. Karena itu 05A masih **checkpoint implementasi lokal, belum siap integration release**.

## Lanjut ke 05B

Source 05A dapat menjadi dasar 05B setelah Antigravity mereview diff tenant/permission dan QA residual 05A ditutup. 05B hanya menambah Desktop/Mobile/Automatic Mode sesuai keputusan owner; jangan mengubah sidebar desktop menjadi overlay. 05C mencakup PWA dan final testing/handover. Satu deployment gabungan dikelola Antigravity setelah 05A–05C selesai.
