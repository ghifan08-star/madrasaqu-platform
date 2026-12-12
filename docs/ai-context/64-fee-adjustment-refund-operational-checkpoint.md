# Checkpoint 64 — Keringanan dan refund SPP

Lanjutan `dce0308` di PostgreSQL disposable `madrasaqu_corrective_057_clean`, backend/Vite lokal dan fixture DPA/GWI. Tidak ada production mutation, push/merge/deployment; file owner/Antigravity tidak disentuh.

HTTP/PG membuat discount 10000 `Beasiswa QA disposable` pada demand fixture belum dibayar dan partial refund CASH 10000 pada payment fixture. Pengulangan masing-masing Idempotency-Key hanya menghasilkan satu `fee_demand_adjustments` dan satu `fee_refunds`; PG payment menjadi PARTIALLY_REFUNDED. Browser Refund menampilkan nomor, siswa, payment, alasan dan COMPLETED. Setelah restart backend, API/PG masih membaca refund/adjustment. Tenant GWI tidak melihat keduanya dan filter adjustment cabang Noida tidak memuat record Dwarka.

Browser Keringanan awalnya menampilkan baris sintetis `Concession`/`Administrative adjustment`, meski PG menyimpan nama/alasan asli. Akar masalah: frontend membangun adjustment dari agregat demand. Ditambahkan GET `/fees/adjustments` yang menggunakan permission `fees.read`, scope tenant/cabang, dan repository adjustment asli; frontend memakai endpoint itu tanpa mengubah tabel/desain. Retest browser menampilkan UUID record, `Beasiswa QA disposable`, alasan asli, 10000 dan APPROVED. Backend `tsc` dan API readback lintas tenant/cabang lulus. Panduan UI `modern-web-guidance` responsive-table dibaca; markup tabel existing dipertahankan.

Baris 10–11 worklist kini punya bukti fungsi parsial. Tiga halaman masih smoke-only: 12, 15, 35. WAIVER/full refund, form browser, role negatif lain dan provider staging belum diuji.
