# PRD-004 — Profil dan Buku Alamat

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-004` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pengguna (user), Sistem. |

## Ringkasan

Pengguna mengelola data diri dan daftar alamat pengiriman tersimpan.

## Alur Bisnis

1. Pengguna membuka halaman profil: melihat dan mengubah nama, nomor HP, dan alamat.
2. Pengguna membuka buku alamat: melihat daftar alamat; alamat default ditandai.
3. Menambah alamat: label (bawaan "Rumah"), nama penerima, telepon, alamat jalan, kode pos 5 digit, area tujuan (hasil pencarian wilayah), dan pilihan jadikan default. Alamat pertama otomatis menjadi default.
4. Mengubah/menghapus alamat; menetapkan alamat lain sebagai default (default lama otomatis tidak default lagi).

## Aturan Bisnis

- Nama wajib diisi (2-100 karakter); nomor HP mengikuti format Indonesia (+62/62/0 diikuti 8-13 angka); kode pos 5 digit; alamat maksimal 500 karakter.
- Bila alamat default dihapus, alamat lain dipromosikan menjadi default.
- Nilai kosong yang dikirim untuk field opsional ditolak sebagai isian tidak valid (bukan menyebabkan kegagalan sistem).
- Data profil hanya dapat diubah oleh pemiliknya.

## Kriteria Penerimaan

- Perubahan profil tersimpan dan tampil di seluruh halaman.
- Alamat baru dengan area tujuan tersimpan dapat dipakai saat checkout.
- Menetapkan default membuat tepat satu alamat berstatus default.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
