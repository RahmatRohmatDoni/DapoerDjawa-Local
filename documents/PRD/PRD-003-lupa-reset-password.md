# PRD-003 — Lupa dan Reset Password

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-003` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pengunjung/pengguna, Sistem. |

## Ringkasan

Pengguna dapat meminta tautan reset password ke email terdaftar dan mengatur password baru.

## Alur Bisnis

1. Pengguna memasukkan email di halaman lupa password.
2. Sistem selalu menampilkan respons umum yang sama (tidak membocorkan apakah email terdaftar).
3. Bila email terdaftar dan aktif, sistem membuat token reset (berlaku 30 menit), menyimpannya dalam bentuk hash, dan mengirim tautan reset ke email.
4. Pengguna membuka tautan, sistem memeriksa token masih berlaku, lalu pengguna mengisi password baru (minimal 8 karakter).
5. Sistem menyimpan password baru, membatalkan token, mencabut seluruh sesi lama, dan meminta pengguna masuk kembali.

## Aturan Bisnis

- Token reset sekali pakai, kedaluwarsa 30 menit setelah dibuat.
- Permintaan ulang dalam waktu dekat dibatasi (cooldown) untuk mencegah penyalahgunaan.
- Password baru tidak boleh sama dengan password lama? Tidak diwajibkan; yang wajib adalah panjang minimal 8 karakter.
- Tautan reset yang tidak valid ditampilkan sebagai kegagalan pada halaman lupa password.

## Kriteria Penerimaan

- Email tak terdaftar tetap mendapat respons umum dan tidak menerima email.
- Token kedaluwarsa/terpakai ditolak.
- Setelah reset berhasil, semua sesi lama tidak berlaku.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
