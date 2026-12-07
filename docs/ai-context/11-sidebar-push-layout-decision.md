# Keputusan Layout Sidebar Auto-Hover

> Catatan lintas-agent Codex dan Antigravity. Perubahan ini menjaga shell Madrasaqu tetap sebagai push layout desktop.

## Latar belakang

Commit awal `b1ca846` menambahkan collapsed-by-default dan hover-to-expand. Pada desktop, isi panel diposisikan absolut di dalam rail 76 px. Akibatnya panel terbuka menimpa sebagian header, tab workspace, dan konten. Owner mengonfirmasi bahwa perilaku itu tidak sesuai; mekanisme lebar flex sebelum `b1ca846` harus dipertahankan.

## Keputusan desain

- Desktop idle: sidebar selebar 76 px, ikon dan tombol panah tetap terlihat.
- Pointer masuk ke area sidebar: lebarnya menjadi 256 px sebagai bagian dari flex row. Workspace di kanan menyusut/terdorong bersama-sama; sidebar tidak menjadi overlay.
- Pointer keluar: sidebar kembali ke 76 px setelah jeda 180 ms. Pointer masuk kembali selama jeda membatalkan penutupan.
- Tombol panah selalu tersedia pada desktop. Klik membuka/menutup secara manual, arah chevron mengikuti state. Fokus keyboard dapat membuka panel; penggunaan pointer pada tombol tidak boleh memicu toggle ganda.
- Reduced-motion meniadakan transisi lebar. Tidak ada state expanded desktop yang disimpan di localStorage.
- Mobile tetap menggunakan drawer, backdrop, dan hamburger; hover/push desktop tidak diterapkan pada breakpoint mobile.
- Branding, ikon, submenu, permission filtering, dark/light theme, dan desain Floating Island dipertahankan.

## Implementasi dan validasi

- `packages/frontend/src/components/layout/Sidebar.tsx`: state hover, delay, toggle manual, drawer mobile, serta lebar desktop pada flex item. Jangan kembalikan `lg:absolute` pada panel atau lebar rail tetap yang membuat panel menimpa konten.
- `packages/frontend/src/components/layout/AppShell.tsx`: Sidebar dan workspace adalah sibling flex. `flex-1 min-w-0` pada workspace membiarkan ruang konten menyesuaikan perubahan lebar sidebar.
- `packages/frontend/src/components/layout/Header.tsx`: kontrol identitas tenant/cabang hanya tampil pada breakpoint `xl` agar toolbar tetap muat ketika ruang kerja lebih sempit.
- QA browser lokal Mode Demo memeriksa 1024, 1280, 1366/1440 px dan 390×844 px; `documentElement.scrollWidth` sama dengan viewport. Drawer mobile, submenu, tab workspace, tombol panah, tema terang/gelap, hover masuk/keluar, dan push layout diamati.
- `npm run build` dan `npm run test:backend` wajib lulus sebelum release. Backend tests bukan pengganti QA UI visual.

## Aturan handover

Perubahan perilaku sidebar di masa depan harus menjaga ruang kerja terdorong oleh flex width di desktop. Uji bahwa posisi kiri workspace berubah dari rail 76 px ke sidebar 256 px ketika expanded dan kembali saat collapsed. Jangan menganggap tangkapan visual overlay sebagai bukti push layout. Catat hasil release aktual di dokumen 09 sebelum handover.
