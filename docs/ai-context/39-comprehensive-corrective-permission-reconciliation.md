# Checkpoint 9 — rekonsiliasi permission literal, 11 Desember 2026

Pemindaian `requirePermission`, `usePermission`, dan `hasPermission` pada source frontend/backend menemukan `transport.student_assignment.manage` di tombol akhiri penugasan, sedangkan backend PUT `/transport/student-assignments/:id/end` memakai `transport.student_assignment.update`. UI diselaraskan ke kode backend yang sudah ada. Tidak ada permission baru atau grant sensitif yang ditambahkan.

Tes integrasi read-only pada PostgreSQL disposable membandingkan 110 kode permission literal route/UI dengan 156 entri katalog: **0 missing**. Query grant untuk 16 kode migration 048 menghasilkan **0 role grant**. Pemeriksaan ini tidak menyimpulkan bahwa semua role efektif, data scope, entitlement, direct URL, dan endpoint dinamis telah benar. Pemanggilan permission yang dibangun secara dinamis atau pola sintaks lain belum tercakup pemindai literal.

`npm run build` dan `npm run test:backend` lulus (320/320). `git diff --check` lulus.

Tes role positif/negatif dan browser tombol transport masih terbuka; prerequisite penugasan transport valid belum dibuat pada fixture ini. Tidak ada perubahan production.
