# Arsitektur & Teknologi (`madrasaqu-platform`)

## Prinsip portabilitas Program 03A (9 Desember 2026)

Pengembangan memakai **Vendor Independence / Avoid Vendor Lock-in**: pertahankan kontrak API, gunakan PostgreSQL standar dan environment variables untuk konfigurasi, serta tempatkan integrasi eksternal di adapter. Program 03A tidak memindahkan hosting atau merombak infrastruktur.

Dependensi yang sudah ada: `pg` dan `DATABASE_URL` untuk PostgreSQL; `@supabase/supabase-js` dan `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` untuk adapter cloud; SQL migration 001–035 termasuk RPC PostgreSQL pada operasi atomik dan ACL; Render untuk backend serta Hostinger/GitHub Actions untuk frontend. Mode memory dan Demo adalah jalur lokal, bukan pengganti persistence. Sebelum pindah ke VPS, Docker, Supabase Self-Hosted, atau PostgreSQL mandiri, verifikasi kompatibilitas RPC, RLS/grants, migrasi, backup/restore, dan konfigurasi runtime pada lingkungan target. `supabase_vault` pada backup historis masih membatasi restore penuh lintas lingkungan; jangan menganggap portabilitas operasional sudah teruji.

> **Cakupan Dokumen:** Arsitektur teknis khusus repositori `madrasaqu-platform` (monorepo backend & frontend, pola isolasi multi-tenant, mode database ganda, autentikasi, Mode Demo Sandbox, dan Mode Super Admin Platform).

---

## 1. Struktur Monorepo & Tech Stack

Repositori ini menggunakan **npm workspaces** (`package.json` di root) dengan dua paket utama:

```text
madrasaqu-platform/
├── package.json                 # Skrip orkestrasi root (dev, build, test, db:migrate, db:seed)
├── GEMINI.md                    # Aturan wajib sistem & lokalisasi
├── .env / .env.example          # Variabel lingkungan backend & database
├── .github/workflows/           # CI/CD (deploy-frontend.yml ke Hostinger)
├── _ui_ref/                     # Referensi desain TailAdmin (di-gitignore)
├── .agent/ & .agents/           # Skills & panduan (ui-ux-pro-max, ui-styling, design-system, modern-web-guidance)
└── packages/
    ├── backend/                 # Express + TypeScript + PostgreSQL / Supabase / In-Memory Engine
    └── frontend/                # React 19 + Vite 6 + TypeScript + Tailwind CSS 3 + Lucide Icons
```

### Stack Teknologi
- **Backend (`packages/backend/package.json`):**
  - Runtime: Node.js + TypeScript (`^5.8.2`) + `tsx` (`^4.19.3`)
  - Framework & Validasi: Express (`^4.21.2`), Zod (`^3.24.2`), CORS (`^2.8.5`), `dotenv` (`^16.4.7`)
  - Database & Auth: `pg` (`^8.13.3`), `@supabase/supabase-js` (`^2.49.1`), `jsonwebtoken` (`^9.0.2`), password hashing dengan `crypto.scrypt`
  - Testing: Built-in `node:test` runner via `NODE_ENV=test tsx --test tests/**/*.test.ts` (236 test dalam 28 suite)
- **Frontend (`packages/frontend/package.json`):**
  - UI Library: React `19.0.0`, React DOM `19.0.0`
  - Build Tool: Vite `^6.2.0` (`@vitejs/plugin-react`)
  - Styling: Tailwind CSS `^3.4.17` (`darkMode: 'class'`), `clsx`, `tailwind-merge`, `lucide-react` (`^0.477.0`)

---

## 2. Arsitektur Backend (`packages/backend/src/`)

### A. Pola Berlapis (*Layered Architecture*)
- `app.ts`: Perakitan Express app, CORS dinamis (mengizinkan `localhost`, `127.0.0.1`, `*.vercel.app`, dan domain `lulusinkuy.com`), `seedInMemoryDatabase()`, endpoint `/health`, serta registrasi 20 router API di bawah prefix `/api/v1`.
- `config/env.ts`: Mencari `.env` secara berurutan dari `process.cwd()`, `../../.env` (root monorepo), hingga `../../../.env`.
- `routes/` (20 file router): Validasi payload dengan Zod, middleware autentikasi & otorisasi, meneruskan ke service.
- `services/`: Logika bisnis, isolasi tenant, validasi hak akses & *data scope*.
- `repositories/`: Abstraksi akses data yang kompatibel dengan mode In-Memory maupun PostgreSQL/Supabase.

### B. Mode Database Ganda (`packages/backend/src/db/client.ts`)
Backend mendukung pergantian otomatis antara dua mode:
1. **Production Mode (PostgreSQL / Supabase):** Aktif saat `DATABASE_URL` valid dan terkonfigurasi. Menggunakan `pg.Pool` (`max: 20`, SSL non-localhost) atau `SupabaseDatabaseClient`.
2. **In-Memory Relational Engine (Standalone / Test Mode):** Aktif otomatis saat `DATABASE_URL` kosong/tidak valid atau saat `NODE_ENV=test`. Seluruh data awal di-seed oleh `seedInMemoryDatabase()` dari `src/db/seed.ts`.

### C. Skema Database Inti (`001` s/d `024`)
Terdapat 24 file migrasi SQL di `packages/backend/src/db/migrations/` (plus `consolidated_supabase_setup.sql` untuk provisioning cepat ke Supabase):
- `001`–`004`: Skema inti multi-tenant (`schools`, `locations`, `users`, `roles`, `permissions`), kebijakan RLS, system seed, demo seed.
- `005`–`012`: *Universal User Model* (satu tabel `users` untuk semua peran: Siswa, Guru, Staf, Orang Tua, Admin), `student_profiles`, `staff_profiles`, struktur akademik, jadwal (`timetable`), absensi universal (`user_attendance`), partial unique index enrollment.
- `013`–`024`: Keuangan/SPP (`fees`), ujian & rapor (`exams`), komunikasi (`communication`), transportasi (`transport`), inventaris & pesanan (`inventory`), aset (`assets`), perpustakaan (`library`), lokalisasi mata uang (`currency`), dan PPDB (`admissions`).

> **Prinsip Penting (Model Pengguna Universal):** Hanya ada **satu tabel `users`**. Siswa, guru, staf, orang tua, dan admin semua berada di `users` dan dibedakan lewat klasifikasi `user_type` serta tabel ekstensi (`student_profiles`, `staff_profiles`). Otorisasi selalu memakai `User -> Roles -> Permissions -> Data Scope`.

### D. Autentikasi & Isolasi Tenant (`auth.service.ts` & `credentials.repository.ts`)
- Login normal membutuhkan `schoolId` (Kode Lembaga, mis. `MAK-ALH-001`), `username`, dan `password`.
- **Pengecualian Khusus Super Admin Platform (`ghifan.superadmin`):**
  - Sejak commit `6516169`, `schoolId` bersifat opsional di skema Zod `auth.routes.ts`. Jika dikosongkan dan username adalah Super Admin global (`findSuperAdminByUsername`), sistem mengizinkan login global tanpa kode sekolah.
  - **Batasan Keamanan Kritis:** Flag `is_super_admin: true` hanya diberikan untuk pemilik platform global (`userType.code === 'SUPER_ADMIN' && !user.school_id` atau `user.username === 'ghifan.superadmin'`). Admin tertinggi milik satu sekolah tetap memiliki `is_super_admin: false` (`is_school_super_admin: true`) agar isolasi antar-tenant tidak bocor.

---

## 3. Arsitektur Frontend (`packages/frontend/src/`)

### A. Konteks Inti (Wajib Dijaga Integritasnya per `GEMINI.md`)
1. **`src/api/client.ts`:**
   - Menentukan `API_BASE_URL` dari `VITE_API_URL` (atau fallback relatif `/api/v1` yang di-proxy oleh `vite.config.ts` ke `http://127.0.0.1:4000` saat dev).
   - Menyimpan `sms_auth_token` dan `sms_active_branch_id` di `localStorage`, serta menyuntikkan header `Authorization` dan branch context secara otomatis.
   - **Interceptor Mode Demo:** Sebelum melakukan `fetch`, `request()` mengecek `isDemoModeActive()`. Jika aktif, seluruh request dibelokkan ke `handleDemoRequest()` di `src/demo/demoSandbox.ts`.
2. **`src/context/AuthContext.tsx`:** Mengelola sesi pengguna, `userContext`, `activeBranchId`, login/logout, dan status `isSuperAdmin`.
3. **`src/context/WorkspaceContext.tsx`:**
   - Mengelola **multitasking workspace berbasis tab** dengan kapasitas maksimal **10 tab aktif** (`MAX_WORKSPACE_TABS = 10` — divalidasi oleh unit test backend `tests/ui-ux-module-correction.test.ts`!).
   - Menjaga state form antar tab menggunakan pola `display: flex` / `display: none` tanpa unmounting.
   - Untuk Super Admin Platform (`isSuperAdmin === true`), tab pembuka default diarahkan langsung ke **`SUPERADMIN_TAB`** (`moduleKey: 'schools'`, judul `'Tata Kelola Platform'`), bukan dashboard operasional satu sekolah (commit `f86d20f`).
4. **`src/context/ThemeContext.tsx`:**
   - Mengelola tema terang/gelap (`light` / `dark`), default `light`, tersimpan di `localStorage`, dan menyinkronkan class `dark` pada `document.documentElement` (`<html>`).

### B. Mode Demo Interaktif (`src/demo/demoSandbox.ts` & `DemoModeBanner.tsx`)
- Memungkinkan pengunjung mencoba seluruh antarmuka aplikasi secara penuh **tanpa akun, tanpa login manual, dan tanpa menyentuh database produksi**.
- Menggunakan data dummy lembaga contoh **MA Al-Falah Nusantara** (`MAF-ALF-001`) dengan simulasi transaksi, siswa, guru, SPP, dan fitur reset data demo.
- Dikendalikan oleh tombol *"Coba Mode Demo"* di `LoginScreen.tsx` (selama `VITE_ENABLE_DEMO_LOGIN` aktif).

### C. Mode Pemilik Platform vs Mode Pantau Sekolah (`Sidebar.tsx` & `SchoolsModule.tsx`)
- Saat `is_super_admin: true`, `Sidebar.tsx` memiliki saklar mode (`isPlatformMode` di `localStorage`):
  - **Mode Pemilik Platform:** Sidebar hanya menampilkan 3 kategori tata kelola SaaS (`PLATFORM_GOVERNANCE`, `PLATFORM_USERS`, `PLATFORM_SYSTEM`) tanpa menu operasional harian sekolah.
  - **Mode Pantau Sekolah:** Dapat diaktifkan lewat saklar di atas sidebar atau tombol **"Pantau Dasbor Sekolah"** pada kartu klien di `SchoolsModule.tsx` (mengirim event `madrasaqu_switch_mode`).
- `SchoolsModule.tsx` menyediakan: metrik KPI platform, daftar lembaga terdaftar, saklar status Aktif/Nonaktif, modal **Saklar Modul (Feature Flags)** dengan preset *Basic / Pro / Enterprise*, arsipkan klien dengan modal konfirmasi, serta tambah klien sekolah baru beserta akun admin awalnya.
