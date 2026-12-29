# PRD-013 — Ulasan dan Rating Produk

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-013` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pelanggan, Admin, Owner, Sistem. |

## Ringkasan

Pelanggan memberi rating dan ulasan per produk; Admin/Owner dapat membalas atau menghapus ulasan; ulasan tampil di halaman produk.

## Alur Bisnis

1. Pelanggan membuka detail produk dan mengisi rating 1-5 bintang serta komentar.
2. Sistem memvalidasi produk ada, varian (bila dipilih) milik produk tersebut, rating 1-5, komentar 3-1000 karakter, dan pelanggan belum pernah mengulas produk yang sama.
3. Ulasan tersimpan dengan nama tampilan pengguna dan tampil di halaman produk.
4. Admin/Owner dapat membalas (1-1000 karakter) atau menghapus ulasan.
5. Pemilik ulasan dapat menghapus ulasannya sendiri; Admin/Owner juga dapat menghapus ulasan.

## Aturan Bisnis

- Satu ulasan per produk per pengguna (kombinasi produk + pengguna unik).
- Rating 1-5; komentar 3-1000 karakter; balasan 1-1000 karakter.
- Varian ulasan opsional dan harus milik produk yang diulas.
- Penghapusan ulasan boleh dilakukan oleh pemilik ulasan sendiri atau Admin/Owner; membalas ulasan hanya dapat dilakukan Admin/Owner.
- Menulis ulasan tidak dibatasi status pesanan di sistem saat ini (ulasan terbuka untuk pembeli yang sudah masuk).

## Kriteria Penerimaan

- Ulasan kedua untuk produk yang sama ditolak.
- Ulasan tampil beserta nama dan rating.
- Admin/Owner dapat membalas dan menghapus; pemilik ulasan dapat menghapus ulasannya sendiri.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
