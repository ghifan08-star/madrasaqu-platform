# Security & Multi-Role Test Matrix

Status menyatakan **gate per role lengkap**, bukan hasil satu endpoint. Backend API tetap otoritas; visibilitas Sidebar bukan grant. Baseline audit memiliki 388 request negatif dan 162 GET berizin pada fixture lama; tes ini belum dijalankan ulang setelah seluruh corrective changes. Tes sesi ini: Teacher PG HTTP (assignment aktif/dicabut, cabang, direct ID/search), storage HTTP memory/mock, permission catalog PG, serta gate workspace frontend.

| Principal | Scope dan jalur yang dibuktikan | Status gate | Yang belum dibuktikan |
|---|---|---|---|
| Platform Super Admin | Isolasi role global pada PG dan source; checkpoint 44–48 | BLOCKED | API/browser owner lintas tenant, direct ID/export dan entitlement efektif. |
| School Director | Login, refresh, relogin, restart backend pada browser fixture checkpoint 34 | BLOCKED | Positive/negative seluruh domain, cabang, report/export, storage. |
| School Admin | Role sekolah tidak boleh memperoleh scope `ALL_SCHOOLS` pada RPC | BLOCKED | Seluruh endpoint dan browser non-Demo. |
| Branch Admin | Suite backend memeriksa sebagian penempatan siswa cabang | BLOCKED | Cabang asing pada semua CRUD dan export. |
| Teacher | PG HTTP roster tanpa/aktif/dicabut assignment, lintas cabang dan direct ID/search lulus | BLOCKED | Dashboard agregat, export, portal, seluruh variasi kelas/tenant dan browser setelah perubahan. |
| Staff umum | Browser akun fiktif `classes.view` saja: sidebar hanya kelas dan inbox; keuangan/ujian/transport tersembunyi. Klik shortcut Buku Nilai ditolak AppShell; shortcut kini disembunyikan. | BLOCKED | Role matrix penuh, cabang/tenant dan seluruh domain. |
| Bendahara/Finance | Enam projection PG lulus. Browser akun fiktif `fees.read` saja: finance tampak, kelas/ujian tidak; login dan refresh lulus setelah 403 `/locations` ditangani. Dasbor keuangan memuat metrik tanpa 403 sesi akademik dan menyembunyikan Input SPP. | BLOCKED | Invoice→bayar→kuitansi→refund, cabang/tenant dan seluruh halaman. |
| Petugas Library/Operasional | Baseline alur API/PG terbatas, counter copy concurrency | BLOCKED | Hak per objek, direct ID/export, semua mutasi dan browser. |
| Student | Fondasi role existing dan suite memory; tidak ada tes PG/portal lengkap | NOT TESTED | Isolasi diri/kelas/cabang/tenant dan browser. |
| Parent | Storage tanpa hak ditolak pada tes memory HTTP; baseline Parent 0 rights | BLOCKED | Hubungan anak, direct ID/export/portal dan storage cloud. |
| Mode Demo | Browser sesi ini membuka dasbor keuangan/ujian, tanpa Tata Kelola Platform | BLOCKED | Seluruh 56 halaman dan pembuktian isolasi provider lintas proses. Bukti UI saja, bukan persistence. |
| Tanpa autentikasi | Baseline 401 pada route terpilih | NOT TESTED | Seluruh 395 route sesudah perubahan. |

**Direct URL/tab:** AppShell menolak 44 module key domain bila permission entry tidak ada, termasuk alias tab tersimpan. Tes pure gate 2/2 lulus; klik shortcut Buku Nilai pada browser akun class-only menampilkan penjelasan penolakan, tanpa data. Semua variasi deep link/tab belum diuji. **Direct API/ID/export:** backend guard dan tes Teacher PG parsial; matriks 395 route audit masih static only, maka gate lengkap BLOCKED. **Storage:** uploader+tenant metadata dan signed URL mock lulus; akses legacy tanpa metadata ditolak, sharing dan provider aktif BLOCKED. **Subscription entitlement:** middleware ada, tetapi matriks role × entitlement aktual belum diuji.
