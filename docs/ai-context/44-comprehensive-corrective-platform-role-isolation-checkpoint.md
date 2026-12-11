# Checkpoint 14 — isolasi grant platform dan role sekolah, 11 Desember 2026

`is_school_super_admin` sebelumnya melewati pemeriksaan grant sepenuhnya. Akun sekolah dapat memasang scope `ALL_SCHOOLS` pada role sekolah; template `SUPER_ADMIN` global juga dapat dipilih untuk akun sekolah. Penugasan role melalui service membersihkan role lama sebelum memastikan seluruh role baru sah. Perbaikan ini:

- Menolak scope `ALL_SCHOOLS` untuk pemberi grant non-platform pada pembuatan role, grant satuan, dan grant bulk. Scope default bulk untuk akun sekolah kini `ALL_LOCATIONS`, sedangkan platform tetap `ALL_SCHOOLS`.
- Menolak `ALL_SCHOOLS` pada role milik sekolah di repository, serta menolak penugasan role global `SUPER_ADMIN` atau role dengan grant `ALL_SCHOOLS` kepada akun sekolah.
- Memvalidasi tenant pengguna dan seluruh role sebelum menghapus assignment lama. Readback role dan izin efektif mengabaikan assignment platform historis pada akun sekolah. Daftar/detail role untuk akun sekolah menyembunyikan template platform.

Tes memori menolak ketiga jalur grant global dan assignment role platform, mempertahankan assignment lama saat penolakan, membuktikan scope default sekolah, dan memastikan assignment historis pada role platform maupun role tenant tidak menghasilkan izin global. Tes PostgreSQL disposable menolak assignment platform dan menyaring assignment historis yang disisipkan sementara lalu dibersihkan. Tes keamanan terarah 20/20 lulus; suite backend 322/322 lulus sebelum penyaringan daftar role terakhir, kemudian tes terarah lulus kembali. `npm run build` dan `git diff --check` lulus.

Batas: perubahan role bulk masih memakai clear lalu insert terpisah dan dapat parsial jika provider gagal di tengah; perlu transaksi/RPC sebelum release. Tidak ada migration, perubahan production, atau deployment.
