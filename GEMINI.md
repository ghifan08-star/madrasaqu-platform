# MADRASAQU PLATFORM - PANDUAN PENGEMBANGAN & ATURAN WAJIB

> **Madrasaqu**: Solusi Sistem Digital untuk Sekolah, Madrasah, Yayasan, dan Lembaga Pendidikan.

## ATURAN WAJIB SISTEM

**Vendor Independence / Avoid Vendor Lock-in:** Kembangkan fitur dengan prinsip Preserve, Improve, Extend. Pilih PostgreSQL standar, konfigurasi lewat environment variables, kontrak API independen, dan adapter bila integrasi eksternal diperlukan. Dokumentasikan dependensi Supabase dan Render yang sudah ada; jangan menambah ketergantungan vendor tanpa alasan bisnis. Pemindahan hosting/infrastruktur adalah pekerjaan terpisah.

1. **Struktur Monorepo Terjaga**
   - Pertahankan struktur monorepo (`packages/frontend` dan `packages/backend`).
   - Jangan memecah atau memindahkan folder kerja tanpa izin eksplisit.

2. **Integritas Database & API Backend**
   - **DILARANG** mengubah struktur skema database inti (`001` s/d `024`) maupun endpoint API backend yang telah terdaftar.
   - Semua migrasi dan schema definitions harus konsisten dengan kontrak yang ada.

3. **Kredensial & Lingkungan Berbasis .env (Siap Migrasi GCP)**
   - Semua kredensial, kunci otentikasi, rahasia database, dan URL API **wajib** menggunakan environment variable (`.env`).
   - Dilarang keras melakukan *hardcoding* nilai sensitif atau alamat URL host agar aplikasi siap dideploy ke Google Cloud Platform (GCP - Cloud Run, Cloud SQL, dsb).

4. **Integritas Client Context & Arsitektur Frontend**
   - Saat merombak antarmuka (UI/UX), pastikan modul inti berikut tetap berfungsi normal:
     - `src/api/client.ts` (API Client & header injeksi otomatis)
     - `usePermission` (Role-based access control & permission checker)
     - `WorkspaceContext` (Sistem tab multitasking & context sekolah/cabang)

5. **Lokalisasi Pendidikan Indonesia & Standar Finansial**
   - Gunakan peristilahan pendidikan Indonesia yang umum, formal, dan inklusif untuk semua jenjang (Sekolah, Madrasah, Pesantren, Lembaga Pendidikan):
     - **Siswa** (bukan sekadar Student)
     - **Guru & Staf** (bukan sekadar Faculty/Employee)
     - **Kelas & Rombel** (Rombongan Belajar)
     - **SPP & Keuangan** (bukan sekadar Fees)
     - **PPDB** (Penerimaan Peserta Didik Baru / Admissions)
     - **Absensi & Presensi** (Attendance)
     - **Rapor & Nilai** (Examinations & Marks)
     - **Profil Lembaga / Yayasan** (School / Foundation Profile)
   - Format mata uang default adalah **Rupiah (`Rp `)** di `src/utils/currency.ts` dengan locale `id-ID`.

6. **Desain & Identitas Visual**
   - Mengadopsi desain kartu bersih putih-terang (Clean White Card UI) terinspirasi dari TailAdmin (`_ui_ref/`) dengan tema Biru Cerah & Putih (#2563EB / #0EA5E9 dan #FFFFFF / #F8FAFC) yang modern, segar, dan profesional.

7. **Standar Desain & Aturan UI-UX Pro Max (Wajib)**
   - Sebelum membuat atau mengedit komponen UI apa pun di Madrasaqu, wajib membaca dan menerapkan aturan dari `.agent/skills/ui-ux-pro-max/SKILL.md`, `references/pro-rules.md`, `data/stacks/react.csv`, `data/stacks/html-tailwind.csv`, dan `.agent/skills/ui-styling/references/tailwind-responsive.md`.

8. **Standar Uji Data Operasional (Program 04)**
   - Fitur input, import, edit, dan penyimpanan wajib diuji dengan akun non-Demo melalui backend dan PostgreSQL lokal terisolasi memakai fixture fiktif. Mode Demo hanya membuktikan simulasi UI/UX.
   - Pisahkan laporan bukti browser, API, PostgreSQL, dan Demo. Verifikasi persistence setelah refresh dan login ulang. Jangan mengakses atau mengubah database production.


12. **Standar Lokalisasi Indonesia**
    - Gunakan `docs/product/INDONESIAN_LOCALIZATION_STANDARD.md` dan `docs/product/LOCALIZATION_GLOSSARY.md` untuk teks pengguna, placeholder, format, dan identitas produk. Jangan menerjemahkan identifier teknis atau mengubah data yang sudah tersimpan.
    - Perubahan default provisioning, pajak, zona waktu, skala penilaian, dan nilai awal formulir yang disimpan memerlukan keputusan owner; lihat `docs/product/LOCALIZATION_AUDIT_REGISTER.md`.
