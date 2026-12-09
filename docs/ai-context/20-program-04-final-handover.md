# Program 04A–04C — handover gabungan untuk Antigravity

Tanggal: 9 Desember 2026. Branch `codex/smart-onboarding-data-management`, melanjutkan checkpoint 04B `8a332e3`. Ini checkpoint implementasi dan QA **lokal**, bukan release. Tidak ada push, merge, deploy, atau akses database production. Dokumentasi lokal owner/Antigravity yang belum di-commit dipertahankan.

## Hasil produk

- **04A:** Smart Import siswa memakai CSV/XLSX, template, alias header deterministik, mapping manual, preview dan kesalahan per baris, validasi relasi cabang/sesi/kelas/rombel, konfirmasi, hasil, dan retry tanpa duplikasi. Aturan master siswa existing dipertahankan.
- **04B:** Parser, mapping, wizard, dan validasi yang sama diperluas ke guru/pegawai, kelas, rombel, mata pelajaran. Kelima modul menyediakan template XLSX: sheet `Data` berisi header, sedangkan petunjuk, status wajib/opsional, contoh fiktif, dan referensi pilihan berada di sheet `Petunjuk` agar contoh tidak ikut terimpor. Bulk create/update siswa dan guru menyediakan paste tabular, validasi, preview nilai lama/baru, konfirmasi, hasil per baris, dan compare-and-swap `updated_at` untuk konflik versi. Tidak ada bulk delete.
- **04C:** School Setup Wizard opsional dengan tujuh tahap: profil/cabang, sesi akademik, kelas/rombel, mapel, guru/pegawai, siswa, ringkasan. Progres dibaca ulang dari API dan data aktual; pengguna dapat kembali, lanjut, menyegarkan status, atau meninggalkan wizard. Tautan menuju modul existing menyediakan input manual/import; wizard sendiri tidak menulis data atau mengaktifkan sesi. Pengguna sekolah existing tetap memakai modul biasa.
- Import dan bulk tidak membuat akun/password, tagihan, transaksi, atau relasi tambahan di luar aturan existing. Validasi akhir, tenant, cabang, dan dynamic RBAC tetap di backend. Kegagalan satu baris membatalkan unit baris itu; baris yang sukses tetap tersimpan dan dilaporkan.

## Perbaikan relevan yang ditemukan pada QA non-Demo

- List siswa/guru pada mode PostgreSQL sebelumnya jatuh ke penyimpanan memory sehingga data tersimpan tidak tampil kembali. Sekarang list memakai query PostgreSQL berscope sekolah, dengan penyaringan lokasi/record pada route.
- Operasi PostgreSQL untuk kombinasi kelas-rombel dan master mapel sebelumnya jatuh ke memory; repository kini menulis/membaca database. Browser dan API dapat menampilkan data setelah refresh/login ulang.
- Bulk create non-Demo mengirim mapping untuk kolom opsional yang tidak ada, sehingga backend menolak `Pemetaan kolom tidak valid`. Payload kini hanya mengirim field yang benar-benar hadir; retest browser lulus.
- Route akademik memeriksa 14 kode permission yang belum didaftarkan. Migrasi additive 039 mendaftarkan kode dan mewarisi grant **hanya** dari `academics.view/manage` berscope `ALL_SCHOOLS` atau `ALL_LOCATIONS`. Role dengan scope `ONE_LOCATION`, `SELECTED_LOCATIONS`, atau `ASSIGNED_CLASSES` tidak menerima grant otomatis; perlu review eksplisit bila kelak membutuhkan akses akademik granular. Tidak ada perluasan diam-diam untuk role terbatas.

## Bukti QA, dipisahkan menurut lapisan

| Lapisan | Bukti terverifikasi | Batas bukti |
|---|---|---|
| Browser non-Demo + backend lokal + PostgreSQL QA | Login operasional; download template XLSX; Excel siswa dan kelas dengan header berbeda serta mapping manual/otomatis; preview dan konfirmasi; CSV guru, rombel, mapel; bulk edit siswa dan bulk create guru; tampilan hasil; siswa tampil lagi setelah refresh dan login ulang; wizard menampilkan 6/6 tahap dari data aktual. | Screenshot membuktikan alur UI tersebut, bukan beban hosting atau Supabase staging. |
| HTTP/API lokal | `qa-04c-http.ts` PASS pada source akhir: 5 template XLSX, 5 import, 5 retry tanpa duplikasi, 2 bulk update, 2 konflik versi, penolakan permission, isolasi tenant, penolakan header cabang lintas tenant, session dibuat tanpa aktivasi. | Permission dan retry diuji otomatis pada API; tidak semuanya diuji sebagai klik browser. |
| PostgreSQL lokal | Database terisolasi `madrasaqu_04b_test`: satu record per kelas, rombel, mapel, guru, siswa dari fixture run terakhir `mxfn3pr9`; module list siswa/guru membaca ulang. `verify-039-local.ts` PASS: 14 kode, grant tepat `SUPER_ADMIN/ALL_SCHOOLS`, `SCHOOL_DIRECTOR/ALL_LOCATIONS`, `SCHOOL_ADMIN/ALL_LOCATIONS`, masing-masing 14. Migrasi 039 diterapkan ulang dengan `INSERT 0 0` dua kali. | PostgreSQL standar lokal tidak memverifikasi policy/RPC Supabase staging. |
| Mode Demo | Bukti browser 04A–04B pada handover [18](18-program-04a-handover.md) dan [19](19-program-04b-handover.md), termasuk simulasi import dan bulk. | Simulasi UI, **bukan** bukti persistence. |

Screenshot browser non-Demo: [wizard sesudah data tersimpan](../qa/04c/wizard-nondemo-persisted.jpg), [mapping kelas manual](../qa/04c/class-manual-mapping-preview.jpg), [hasil import siswa](../qa/04c/student-import-result.jpg), [siswa setelah login ulang](../qa/04c/student-persisted-after-login.jpg), [bulk edit siswa](../qa/04c/bulk-student-preview.jpg), [bulk create guru](../qa/04c/bulk-staff-create-result.jpg), [hasil guru](../qa/04c/staff-import-result.jpg), [rombel](../qa/04c/section-import-result.jpg), dan [mapel](../qa/04c/subject-import-result.jpg). Fixture fiktif ada di `packages/backend/tests/fixtures/04c/`; kredensial QA berada hanya di file sementara mode 0600 dan tidak masuk repo/screenshot.

Standar pengujian baru tercatat di `AGENTS.md`, `GEMINI.md`, dan [`docs/development/TESTING_STANDARD.md`](../development/TESTING_STANDARD.md): fitur penyimpanan wajib diuji non-Demo dengan PostgreSQL lokal; laporan browser, API, database, dan Demo dipisahkan.

## Migrasi, batas, dan hasil tes

- Migrasi baru Program 04: **036** import siswa atomik; **037** import master guru/kelas/rombel/mapel; **038** bulk update CAS; **039** register permission akademik. Semua additive setelah 035; 001–035 tidak diubah. **036–039 belum diterapkan di Supabase production.** 036–038 dan 039 diuji pada PostgreSQL lokal; 039 juga diuji idempotensi dan batas grant.
- Batas dikodekan: **5 MB/file, 2.000 baris, 60 kolom, 2.000 karakter/sel**; validasi panjang setiap field tetap mengikuti aturan bisnis. Preview 50 baris/chunk, execute 25 baris/chunk secara berurutan. XLSX dibatasi entri ZIP, ukuran terurai, rasio kompresi, dan metode arsip; file tidak disimpan permanen. Benchmark lokal 04B: CSV 2.000 × 60 sebesar 4.800.229 byte, RSS parser 247 MB; XLSX 2.000 × 60 RSS 169 MB; jalur HTTP CSV RSS sekitar **302 MB**. Ini **tidak membuktikan** kapasitas Render Free atau import bersamaan.
- Final: `npm run build` lulus (backend TypeScript, frontend Vite; peringatan ukuran chunk/PostCSS existing); regresi backend `NODE_ENV=test node --import tsx --test tests/**/*.test.ts` **302/302 lulus**, 28 suite, 0 gagal. Perintah npm berbasis `tsx` langsung terhalang IPC sandbox pada run awal; runner ekuivalen dijalankan dengan izin lokal untuk loopback dan lulus. Smoke PostgreSQL/HTTP dan verifikasi migrasi 039 lulus seperti tabel di atas.

## Gate integration review, staging, deployment, rollback

1. Antigravity review diff Program 04 terhadap baseline Program 03, terutama izin akademik 039, scope cabang pada list orang, transaksi dan kontrak import/bulk. Review role terbatas secara eksplisit sebelum memberi grant tambahan; tidak perlu memperluas grant 039 untuk release ini.
2. Ambil backup/snapshot staging, terapkan 036→039 berurutan di staging, verifikasi fungsi 036–038 (`SECURITY INVOKER`, grant `service_role`), grants 039, policy/RLS, serta role sekolah dan cabang. Ulangi browser non-Demo seluruh modul pada staging dan cek persistence, refresh/login ulang, retry, konflik, permission, tenant isolation. Production tetap read-only sampai review ini selesai.
3. Uji file mendekati batas, request timeout, RSS, dan dua import bersamaan pada kapasitas hosting yang sebenarnya. Jika RAM/timeout tidak aman, turunkan batas secara terukur sebelum release; tidak perlu menambah Redis/worker/layanan berbayar pada batch ini.
4. Setelah gate lulus, lakukan satu deployment gabungan sesuai runbook Program 03. Verifikasi migration status, endpoint backend, frontend, template, import dan rollback path pada staging terlebih dahulu. Jangan menganggap migration otomatis diterapkan oleh deployment aplikasi.
5. Jika aplikasi bermasalah, rollback aplikasi ke commit release sebelumnya dan hentikan import baru. Migrasi additive tidak boleh dihapus atau diubah tergesa-gesa ketika sudah ada data import; pulihkan database dari snapshot hanya melalui keputusan release owner dengan penilaian data yang tercipta sesudah snapshot. Pastikan backup, restore, dan rollback aplikasi diuji sebelum production.

**Blocker release:** belum ada bukti Supabase staging (RPC/grants/RLS), batas RAM/timeout/concurrency hosting, dan integration review Antigravity. Program 04 belum layak diklaim live/siap production dari hasil lokal ini. Tidak ada fitur 04B tambahan atau AI Agent pada 04C.
