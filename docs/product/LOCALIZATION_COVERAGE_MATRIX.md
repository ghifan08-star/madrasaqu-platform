# Matriks Cakupan Audit Lokalisasi

Baseline source: `f3c4896`; inventaris 10 Desember 2026: **26 domain modul, 115 file tampilan TSX modul, 20 komponen TSX, 22 file route backend**. `packages/frontend/src` berisi 152 file termasuk utilitas. Inventaris AST menemukan 4.815 kemunculan JSX literal (3.427 teks unik) dan 382 atribut placeholder. Angka ini adalah cakupan pencarian source, bukan 4.815 masalah.

Status `Audited` berarti inventaris source dan pencarian string selesai. Status `Verified` hanya diberikan pada pemeriksaan yang benar-benar diuji. Pemeriksaan setiap kombinasi role dan kondisi UI belum lengkap.

| Domain modul | File TSX | Status source | Status browser |
| --- | ---: | --- | --- |
| academics | 12 | Audited; terjemahan terarah | Not Yet Tested |
| admissions | 1 | Audited; default data dilindungi | Not Yet Tested setelah perubahan |
| assets | 9 | Audited; terjemahan terarah | Not Yet Tested |
| attendance | 5 | Audited; terjemahan terarah | Not Yet Tested |
| audit | 1 | Audited; terjemahan terarah | Not Yet Tested |
| communication | 7 | Audited; zona penjadwalan dilindungi | Not Yet Tested |
| dashboard | 1 | Audited | Verified: direktur dan guru non-Demo lokal |
| designations | 1 | Audited; terjemahan terarah | Not Yet Tested |
| exams | 8 | Audited; skala CBSE dilindungi | Not Yet Tested |
| features | 1 | Audited; terjemahan terarah | Not Yet Tested |
| fees | 10 | Audited; GST dilindungi | Not Yet Tested |
| import | 2 | Audited; kontrak template dilindungi | Not Yet Tested |
| inventory | 15 | Audited; terjemahan terarah | Not Yet Tested |
| library | 12 | Audited; terjemahan terarah | Not Yet Tested |
| locations | 1 | Audited | Not Yet Tested |
| parents | 1 | Audited; terjemahan terarah | Not Yet Tested |
| roles | 6 | Audited; kode permission dilindungi | Not Yet Tested |
| schools | 1 | Audited; default provisioning dilindungi | Not Yet Tested |
| settings | 2 | Audited; terjemahan terarah | Not Yet Tested |
| setup | 1 | Audited; terjemahan terarah | Not Yet Tested |
| staff | 1 | Audited; terjemahan terarah | Not Yet Tested |
| students | 2 | Audited; default nationality dilindungi | Verified: direktori dan modal setelah perubahan pada akun direktur lokal |
| taxonomy | 3 | Audited; terjemahan terarah | Not Yet Tested |
| timetable | 2 | Audited; terjemahan terarah | Not Yet Tested |
| transport | 9 | Audited; terjemahan terarah | Not Yet Tested |
| users | 1 | Audited | Not Yet Tested |

| Area lintas modul | Status | Bukti/batas |
| --- | --- | --- |
| Login, sidebar, header, tab kerja, Command Palette, pencarian global, Demo | Audited | Login direktur/guru, header 320 px sebelum/sesudah, tab kerja, dan pencarian global terlihat; role lain dan seluruh kondisi Demo belum. |
| Form, modal, drawer, tabel, empty/loading/error state | Audited | AST JSX dan atribut placeholder; string runtime dinamis masih memiliki sisa Inggris. |
| Branding, currency, date, phone | Audited | Tes currency/date ada; format kontak dan timestamp belum menyeluruh. |
| API, validasi, laporan/PDF, seed, migrasi, import/export | Audited | Pencarian source; banyak elemen dilindungi sebagai kontrak/perilaku. |
| PWA | Audited | Build menjalankan stamp service worker; perangkat fisik belum diuji. |

Penghitungan kandidat sisa bahasa Inggris melalui regex tidak dapat dipakai sebagai jumlah bug karena kata `Status`, `Total`, dan kode permission juga valid. Register audit mencatat temuan terkonfirmasi; audit lanjutan harus memeriksa kondisi UI yang belum dibuka satu per satu.
