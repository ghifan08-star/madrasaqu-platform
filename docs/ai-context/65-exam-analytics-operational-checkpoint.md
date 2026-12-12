# Checkpoint 65 — Statistik hasil ujian

Lanjutan `7956512` pada PostgreSQL disposable dan fixture ujian fiktif `REL-EXAM-1212`. Tidak ada production mutation/deployment; file owner/Antigravity tidak disentuh.

Browser Dasbor Evaluasi menampilkan 1 ujian, 1 hasil terbit, rerata 85% dan ujian PUBLISHED. Halaman Statistik awalnya menampilkan 0 hasil walau tab Analisis Mata Pelajaran menunjukkan 1 siswa/nilai 85 dan Marks Entry Progress 1/1. Akar pertama: komponen mengirim `exam_id/class_id`, sedangkan API mensyaratkan `examId/academicSessionId/classId`. Setelah koreksi parameter, error boundary `resultsLedger.filter is not a function` mengungkap akar kedua: `GET /exams/results` mengembalikan objek `data.results`, bukan array langsung. Komponen kini membaca `results` dan memvalidasi bentuk respons.

Retest browser: 1 siswa, rerata 85%, pass rate 100%, NIS `ADM-2026-9068`, nilai 85/A/PASS, rank #1; pencarian NIS mempertahankan baris. Tab subject menampilkan nilai 85/100%, progress 1/1/100%. Skrip HTTP ujian existing dijalankan ulang: admin results/report-card 200, tenant asing direct card tanpa data, Teacher/Student/Parent 403, anon 401. Tidak ada migrasi atau perubahan kontrak API.

Build frontend `tsc && vite build` lulus. Warning PostCSS `from` dan ukuran bundle tetap backlog nonkritis existing.

Baris 12 dan 15 worklist kini memiliki bukti fungsional parsial. Hanya halaman 35 Kasir Koperasi masih smoke-only; variasi multi-siswa dan cetak belum diuji.
