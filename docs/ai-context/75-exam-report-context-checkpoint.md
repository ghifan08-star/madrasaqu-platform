# Checkpoint 75 — dashboard, leger dan konteks rapor

13 Desember 2026, setelah `1e75ace`. Browser admin fiktif pada PostgreSQL disposable; production tidak disentuh. Perubahan owner/Antigravity tetap dipertahankan.

Browser Dasbor Evaluasi menampilkan dua ujian DRAFT/PUBLISHED, published count 1 dan rata-rata 85. Shortcut Ledger DRAFT menampilkan preview 90/A+/PASS. Tombol Re-Calculate mempertahankan hasil, filter NIS cocok, teks asing memberi 0 dari 1/empty state. PUBLISHED menunjukkan 85/A/PASS. Analitik DRAFT 90 dan PUBLISHED 85, subject performance 1 siswa/85/100%, marks progress 1/1/100%. API/PG recalculation 60→90, direct report, tenant/role negatif dan restart telah lulus pada checkpoint terdahulu.

Shortcut `Lihat Rapor` dari leger PUBLISHED semula membuka rapor DRAFT karena `ReportCardsModule` memilih ujian pertama. `ExamResultsModule` kini mengirim session/exam/class/section melalui parameter workspace; shortcut Rapor pada dasbor juga mengirim session/exam. `ReportCardsModule` memakainya sebagai pilihan awal tanpa mengubah pemilihan manual. Retest browser shortcut leger langsung menunjukkan `REL-EXAM-1212` PUBLISHED dan rapor resmi `CalonQA Release`, NIS `ADM-2026-9068`, nilai 85/A/PASS. Shortcut dasbor belum diretest setelah perubahan terakhir. Build frontend PASS, tes frontend 8/8 PASS. Hasil file PDF/cetak masih belum terverifikasi; akses portal dan multi-siswa tetap worklist.

Matriks **13 PASS, 42 PARTIAL, 0 FAIL, 1 BLOCKED GPS opsional**. Halaman 12–13 PASS untuk fungsi existing, 14–15 PARTIAL. Lanjutkan kelompok ujian/rapor hanya untuk operasi yang tersisa; jangan mengulang status/shortcut yang telah lulus.
