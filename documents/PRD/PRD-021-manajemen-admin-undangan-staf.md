# PRD-021 — Manajemen Admin dan Undangan Staf

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-021` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Owner, Sistem, calon admin. |

## Ringkasan

Owner mengelola daftar admin: mengundang admin baru, mengubah nama, dan menaikkan/menurunkan peran pengguna.

## Alur Bisnis

1. Owner membuka tab Pengaturan > Admin: daftar admin/owner (nama, email, peran, tanggal bergabung).
2. Undang admin: mengisi nama dan email.
   - Email belum terdaftar: sistem membuat akun admin belum terverifikasi, membuat undangan berlaku 48 jam, dan mengirim email undangan; penerima membuka tautan /invite untuk mengatur password.
   - Email sudah terdaftar belum terverifikasi: akun dipromosikan menjadi admin dan dikirimi undangan aktivasi.
   - Email sudah terverifikasi: akun dipromosikan menjadi admin.
3. Ubah nama admin.
4. Ubah peran admin <-> user. Owner tidak dapat diubah; owner tidak dapat mengubah perannya sendiri.
5. Perubahan peran mencabut seluruh sesi pengguna, menaikkan versi token, dan memutus koneksi pembaruan langsung yang sedang terbuka.
6. Semua aksi tercatat di audit log (create_admin, update_admin_name, delete_admin).

## Aturan Bisnis

- Hanya Owner yang dapat mengakses manajemen admin.
- Email admin/owner yang sudah ada ditolak saat diundang.
- Undangan berlaku 48 jam dan sekali pakai; menerima undangan membuat email terverifikasi dan menerbitkan sesi.
- Promosi/demosi tidak mengubah data pesanan milik pengguna tersebut.

## Kriteria Penerimaan

- Undangan baru menghasilkan tautan undangan yang dapat dipakai mengatur password.
- Promosi user terverifikasi langsung menjadi admin.
- Demosi membuat sesi lama tidak berlaku.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
