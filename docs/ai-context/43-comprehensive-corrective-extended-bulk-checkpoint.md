# Checkpoint 13 — batch child record Supabase, 11 Desember 2026

Enam operasi bulk pada `extended-records.repository` sebelumnya memanggil insert tunggal berulang kali saat adapter Supabase aktif. Kegagalan pada baris berikutnya dapat menyisakan baris awal. Kini setiap operasi mengirim satu array insert PostgREST, dengan kunci payload diseragamkan dan satu respons untuk seluruh batch. Respons yang jumlah barisnya tidak sesuai ditandai sebagai hasil tidak pasti agar caller memverifikasi readback sebelum mencoba ulang. Mode Demo dan transaksi PostgreSQL langsung tetap mengikuti jalurnya masing-masing.

Dasar perilaku provider: [Supabase JS menerima array untuk multi-row insert](https://supabase.com/docs/reference/javascript/insert?example=create-a-record-and-return-it&queryGroups=example); [satu request PostgREST berjalan dalam satu transaksi, sedangkan beberapa request tidak dapat digabung lewat supabase-js](https://supabase.com/docs/reference/javascript/using-modifiers-rollback); [PostgREST meminta kunci seragam untuk JSON bulk insert](https://docs.postgrest.org/en/v13/references/api/tables_views.html).

Tes PostgreSQL disposable memverifikasi dua dokumen berhasil disimpan dan foreign key tidak valid pada baris kedua membatalkan seluruh batch. `npm run build`, `npm run test:backend` (320/320), dan `git diff --check` lulus.

Batas: belum ada uji request HTTP terhadap layanan PostgREST lokal atau Supabase aktif. Bila respons hilang setelah commit atau dibatasi jumlah baris, status batch tetap tidak pasti dan tidak boleh diulang otomatis. Operasi bulk lintas beberapa entitas masih memerlukan transaksi terpisah jika dipakai dalam satu workflow. Tidak ada perubahan production atau deployment.
