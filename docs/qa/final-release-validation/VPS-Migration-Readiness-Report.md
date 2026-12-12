# VPS Migration Readiness Report — tanpa pembelian/deployment

**Status: PARTIAL secara teknis, BLOCKED untuk migrasi nyata.** Backend memilih `DATABASE_URL` PostgreSQL standar lebih dulu; adapter Supabase/PostgREST hanya dipakai bila URL/key dikonfigurasi dan `DATABASE_URL` tidak aktif. Mode production menolak startup tanpa database persisten. `HOST` kini configurable (default `0.0.0.0` mempertahankan Render); pada VPS isi `HOST=127.0.0.1` agar hanya reverse proxy lokal yang menjangkau Node. Mode Demo tetap simulasi memori browser terisolasi. **Render Dashboard read-only 11 Desember 2026:** service `madrasaqu-platform` live pada `22ffb21`, environment mempunyai key `DATABASE_URL` dan tidak mempunyai key `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`; log startup menampilkan `PostgreSQL Database (Active)` dan `Database Connected`. Nilai secret tidak dibuka. Ini membuktikan jalur PostgreSQL langsung pada runtime terpasang; host/provider fisik dari URL tidak diverifikasi. Supabase/PostgREST tidak aktif pada service itu. Adapter storage saat ini membutuhkan client Supabase untuk upload production; tanpa dua key tersebut ia menolak upload (fail-closed), sehingga portabilitas berkas dan kesiapan operasional storage tetap BLOCKED. Mode Demo tidak memakai jalur backend ini.

| Area | Status | Bukti dan langkah sebelum cutover |
|---|---|---|
| PostgreSQL standar | PASS fixture lokal; PARTIAL snapshot representatif | Clean migration 001–057 dan dump/restore fixture fiktif cocok. Snapshot production 047 diuji pada clone: upgrade 048–057 lulus dengan 127 tabel bisnis lama identik, tetapi full restore gagal pada dua FK karena 8+1 referensi yatim yang dikonfirmasi read-only pada sumber. Koreksi data dan ulang restore diperlukan sebelum cutover apa pun. |
| Secret/env | PASS source, BLOCKED operasi | `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `HOST`, `PORT` via environment; simpan file env di luar web root dengan izin OS ketat. Jangan memasukkan nilai nyata ke Git/ZIP/log. |
| Foto/dokumen | PASS provider staging; BLOCKED production/VPS | PostgreSQL langsung dan Supabase Storage dapat dikonfigurasi bersama: client Storage dibuat bila `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` ada, sedangkan repository tetap memilih `DATABASE_URL`. Render saat diperiksa tidak memiliki dua key Storage. Staging Free: bucket privat `school-documents`, upload/remove/createSignedUrl, metadata 051, penolakan unsigned/lintas tenant/lintas uploader/legacy tanpa metadata lulus; cleanup 0 objek/metadata. Mock Storage dan authorization HTTP 6/6 juga lulus, tetapi provider+HTTP/browser end-to-end dan production belum. Objek lama tanpa metadata tidak mendapat signed URL. Sebelum pindah provider: inventaris objek, checksum, owner/cabang, kebijakan sharing/backfill dan adapter object storage portabel. |
| Frontend | BLOCKED operasi | Build Vite lokal lulus. `VITE_API_URL` disetel ke domain API baru pada build cutover; Hostinger lama tetap berjalan sampai cutover yang disetujui. PWA/cache diuji pada domain baru. |
| Reverse proxy/HTTPS | NOT TESTED VPS | Contoh Nginx di bawah; validasi `nginx -t`, sertifikat dan renewal hanya pada VPS yang nanti diotorisasi. |
| Proses/restart | PASS backend lokal parsial, NOT TESTED VPS | Backend `HOST=127.0.0.1` dua kali start/health PostgreSQL/stop/restart lulus; browser fixture sebelumnya pulih setelah restart. Unit systemd contoh di bawah belum dieksekusi di Linux. |
| Monitoring/logging | NOT TESTED VPS | Gunakan health DB, log proses/proxy, alert error dan kapasitas; jangan log token, password atau isi dokumen. |
| Backup eksternal/DR | BLOCKED | Dump/restore lokal lulus; jadwal, enkripsi, retensi, backup eksternal dan uji restore berkala belum tersedia. Evaluasi WAL/PITR untuk RPO produksi. |
| Load 10 sekolah | BLOCKED | Baseline hanya 200 health requests/10 klien loopback; tidak mewakili 10 tenant atau transaksi. |

## Konfigurasi contoh, belum diterapkan

Proyek Supabase staging Free yang disiapkan untuk pengujian Storage bersifat sementara. Setelah uji selesai, tutup hanya dengan persetujuan owner sesuai `Antigravity-Deployment-Handover.md`. Tidak ada URL/key staging pada environment production atau konfigurasi cutover; operasional saat ini ditargetkan tetap memakai satu proyek Supabase utama. Rencana VPS mempertahankan PostgreSQL standar dan tidak membutuhkan proyek staging.

File environment di luar checkout/web root (placeholder, tanpa secret):

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=4000
DATABASE_URL=<postgresql-connection-string>
JWT_SECRET=<secret-from-secure-store>
CORS_ORIGIN=https://app.example.invalid
```

Unit systemd contoh (sesuaikan user/path dan Node runtime; `EnvironmentFile` harus dibatasi aksesnya):

```ini
[Unit]
Description=Madrasaqu API
After=network-online.target postgresql.service

[Service]
Type=simple
User=madrasaqu
WorkingDirectory=/srv/madrasaqu/packages/backend
EnvironmentFile=/etc/madrasaqu/api.env
ExecStart=/usr/bin/node dist/server.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Nginx contoh: TLS certificate path, domain dan headers disiapkan setelah domain disetujui; blok HTTP diarahkan ke HTTPS. `proxy_pass` tanpa URI mempertahankan path `/api/v1`.

```nginx
server {
    listen 443 ssl;
    server_name api.example.invalid;
    ssl_certificate /etc/letsencrypt/live/api.example.invalid/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.invalid/privkey.pem;
    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Rujukan resmi untuk contoh dan prosedur: [Nginx proxy module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html), [systemd service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html), [Certbot Nginx/renewal](https://eff-certbot.readthedocs.io/en/stable/using.html), [PostgreSQL pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html) dan [pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html). Konfigurasi belum diuji pada VPS/Linux, sehingga tidak boleh langsung diterapkan ke production.

## Urutan migrasi nanti, menunggu release gate dan izin owner

Backup+restore rehearsal salinan production → hitung tabel/baris per tenant, UUID, FK/orphan, hash, grants dan audit → migrasi file dengan checksum dan metadata owner → jalankan migrasi aplikasi terhadap clone → uji multi-role/API/browser/PWA dan load 10 sekolah → siapkan DNS/TLS/monitoring → jadwalkan freeze mutasi dan delta sync → cutover yang disetujui → smoke/rollback window. Jika gagal, hentikan mutasi, tentukan apakah ada write pada sisi baru, lalu pilih rollback aplikasi/DNS atau restore berdasarkan RPO/RTO yang disetujui; jangan melakukan dual-write tanpa desain konsistensi.
