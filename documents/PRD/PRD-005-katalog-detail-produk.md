# PRD-005 — Katalog dan Detail Produk

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-005` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pengunjung, Pelanggan, Sistem. |

## Ringkasan

Pengunjung dapat menelusuri katalog produk dan melihat detail produk beserta varian, stok, ulasan, dan rekomendasi terkait.

## Alur Bisnis

1. Pengunjung membuka beranda: banner hero, daftar produk dengan foto, nama, dan harga mulai dari varian termurah.
2. Pengunjung membuka detail produk: galeri foto, nama, deskripsi, pilihan varian (ukuran, harga, stok), indikator ketersediaan (tersedia / stok terbatas / habis), jumlah, tombol tambah ke keranjang, daftar ulasan, dan rekomendasi produk terkait (FP-Growth).
3. Pengunjung mencari produk; pencarian mencocokkan nama produk.
4. Pengunjung tanpa akun tetap dapat melihat katalog dan ulasan; menambah ke keranjang memerlukan login.

## Aturan Bisnis

- Harga yang dipakai adalah harga varian yang dipilih; produk dapat memiliki lebih dari satu varian ukuran.
- Produk atau varian dengan stok 0 ditandai habis dan tidak dapat ditambahkan ke keranjang.
- Rekomendasi terkait hanya menampilkan produk yang memiliki stok.
- Nama produk unik (tidak boleh sama dengan produk lain tanpa membedakan huruf besar/kecil); ukuran varian unik dalam satu produk.

## Kriteria Penerimaan

- Katalog menampilkan seluruh produk aktif beserta harga mulai.
- Detail produk menampilkan varian dan status stok yang benar.
- Produk terkait muncul hanya bila aturan asosiasi tersedia.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
