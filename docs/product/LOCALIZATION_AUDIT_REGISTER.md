# Register Audit Lokalisasi Indonesia

Baseline `f3c4896`, audit source 10 Desember 2026. Kategori A = presentasi; B = format dengan tes; C = perilaku/kontrak/data yang dilindungi. Satu baris adalah satu kelompok temuan yang dapat ditindaklanjuti, bukan hitungan seluruh literal dalam aplikasi.

| ID | Area dan lokasi | Kondisi → tindakan | Kategori / risiko | Status dan bukti |
| --- | --- | --- | --- | --- |
| LOC-01 | Placeholder frontend, `packages/frontend/src/modules/`, `components/` | Contoh nama, alamat, telepon, pencarian asing → contoh fiktif Indonesia | A / rendah | Fixed; checkpoint `0048988`; AST 382 atribut placeholder diinventarisasi; browser belum mencakup setiap form. |
| LOC-02 | Teks statis JSX di 26 domain dan komponen | Judul, tombol, label, tabel, empty state Inggris → terjemahan terarah | A / rendah | Fixed sebagian; `0048988`, `5a20488`, `7265ba9`, `5cf580d`, `44ee9bd`; build lulus. Sisa string runtime/dinamis belum dinyatakan selesai. |
| LOC-03 | `packages/frontend/src/utils/currency.ts` | IDR legacy menampilkan simbol/locale India, sementara mata uang non-IDR harus tetap jujur → resolver berbasis currency tersimpan | B / sedang | Fixed; `0048988`; tes 4 kasus utama di dua zona waktu. |
| LOC-04 | `packages/frontend/src/utils/date.ts` dan 22 file tampilan | Tanggal saja dapat bergeser hari → formatter ID `YYYY-MM-DD` stabil; 46 pemanggilan tanpa opsi dipusatkan | B / sedang | Fixed sebagian; `e3da8de`; tes Jakarta/Los Angeles; timestamp dan format eksplisit lain belum dituntaskan. |
| LOC-05 | `packages/backend/src/services/exams.service.ts` | Fallback rapor memakai sekolah/kontak Delhi → identitas fallback Madrasaqu dan kontak kosong bila tak tersedia | A / sedang | Fixed; `0048988`; build backend lulus; perlu QA PDF dengan data sekolah nyata fiktif. |
| LOC-06 | `packages/backend/src/routes/schools.routes.ts:25-35` | Default sekolah baru masih `India`, `Asia/Kolkata`, `en-IN`, 12h dan 2 desimal meski IDR | C / tinggi | Requires Owner Approval; perubahan provisioning dapat memengaruhi sekolah baru dan perlu kontrak serta tes terpisah. |
| LOC-07 | `packages/frontend/src/modules/students/StudentsMasterModule.tsx:135,319-377,425`; `admissions/AdmissionsModule.tsx:133,353` | `Indian`, `Class 10`, `2025-2026`, alamat email `student.dpa.edu` dapat tersimpan | C / tinggi | Requires Owner Approval; browser non-Demo menunjukkan default `Indian`; jangan ubah sebagai placeholder. |
| LOC-08 | `packages/frontend/src/modules/fees/FeeHeadsModule.tsx:269,384` | Label dan kalkulasi GST | C / tinggi | Requires Owner Approval; perlu keputusan pajak Indonesia dan migrasi data/kontrak; tidak diganti menjadi PPN secara kosmetik. |
| LOC-09 | `packages/frontend/src/modules/exams/ExamStructureModule.tsx:680` | Pilihan skala `CBSE (A+ to F)` | C / sedang | Requires Owner Approval; kemungkinan memengaruhi penilaian, jangan relabel tanpa bukti. |
| LOC-10 | `packages/frontend/src/modules/communication/ComposeCommunicationModule.tsx:812` | Jadwal eksplisit `Asia/Kolkata IST` | C / tinggi | Requires Owner Approval; perubahan timezone mengubah waktu kirim; perlu kebijakan zona sekolah. |
| LOC-11 | Migrasi 001–046, seed Demo dan fixture | Jejak India/INR/₹/en-IN dan data historis | C / tinggi | Audited; migrasi historis dan relasi seed dipertahankan. Tidak ada mutasi ALFALAH/production. |
| LOC-12 | Backend auth dan validation messages | Beberapa pesan Inggris dipakai pada pemetaan error auth | C / sedang | Audited; perlu pemetaan keluaran terpisah dengan tes keamanan; tidak mengubah pesan service secara sepihak. |
| LOC-13 | Import/export dan dokumen | Kontrak header/template, data contoh, serta PDF tidak seluruhnya lokal | A/C / sedang | Not Yet Tested secara menyeluruh; tes Smart Import terarah dan pemeriksaan artefak diperlukan sebelum release. |
| LOC-14 | Mode Demo, PWA, multi-role browser | Kondisi UI bercabang menurut role dan jaringan | A / sedang | Not Yet Tested menyeluruh; direktur dan guru non-Demo login pada backend/PG lokal, Demo awal dilihat, perangkat fisik/role lain belum. |
| LOC-15 | ALFALAH `ALF-PST` | Rekonsiliasi `school_id_code` dan enrollment dari handover UAT | C / tinggi | Blocked untuk pekerjaan lokalisasi; hanya rencana read-only di dokumen 26. Tidak ada backfill. |

Ringkasan kelompok: **5 fixed/partially fixed (LOC-01–05), 5 memerlukan keputusan owner (LOC-06–10), 2 audited protected (LOC-11–12), 2 belum teruji menyeluruh (LOC-13–14), 1 diblokir untuk scope ini (LOC-15)**. `Fixed sebagian` berarti cakupan perubahan nyata, bukan klaim semua halaman selesai. Daftar file tepat per commit tersedia melalui `git diff --name-only f3c4896..HEAD`.

Audit source: 26 folder modul, 115 file tampilan modul TSX, 20 komponen TSX, 22 route backend, placeholder JSX, teks JSX, contoh asing, formatter, seed/migrasi, import/export dan dokumen. Pencarian string statis tidak membuktikan semua cabang kondisional; ikuti matriks dan browser QA untuk penutupan temuan.
