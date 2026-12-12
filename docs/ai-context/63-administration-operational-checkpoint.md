# Checkpoint 63 — Administrasi dan batas entitlement

Lanjutan `4108b8b`, browser non-Demo DPA, backend dan PostgreSQL disposable 057. Tidak ada production mutation, push/merge/deployment; perubahan owner/Antigravity tetap terpisah.

Browser Profil Lembaga menampilkan sesi aktif dan parameter akademik DPA; penulisan/rollback settings dan localization PG sudah memiliki bukti pada checkpoint 31/40. Halaman Rights: pencarian `assets.master.view` menyisakan satu izin ASSETS. Penetapan Peran Staf: pencarian akun fixture dan dialog menunjukkan `REL_STAFF_472D9FC6` tercentang; RPC penggantian role atomik dan tenant negatif dibuktikan checkpoint 46. Cakupan Wilayah: staf fixture satu cabang, Dwarka dicentang/Noida tidak; RPC penggantian scope atomik dan tenant negatif dibuktikan checkpoint 47. Audit: filter RBAC mengubah daftar 229→70, Inspect membuka ACCESS_DENIED Student `fees.read` dengan actor, timestamp, event ID dan payload.

`packages/backend/tests/release-feature-config-http.ts` memeriksa fitur `homework`: GET DPA oleh admin DPA 200, GET DPA oleh admin GWI 403, PUT perubahan entitlement oleh admin sekolah DPA 400; nilai `school_features` sebelum/sesudah identik. Penolakan ini sesuai kontrak platform owner; fixture platform owner untuk uji write positif belum tersedia. Browser halaman fitur menampilkan toggle bagi admin sekolah meski API menolak perubahan; affordance/penjelasan izin dicatat backlog. Dialog cakupan menampilkan `Release QA null`, kosmetik backlog.

Baris 51–56 worklist kini memiliki bukti fungsi parsial/prasyarat/penolakan. Lima halaman masih smoke-only: 10–12, 15 dan 35. Tidak ada perubahan kode aplikasi pada checkpoint ini.
