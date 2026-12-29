# PRD-016 — Manajemen Produk dan Varian

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-016` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Admin, Owner, Sistem. |

## Ringkasan

Admin/Owner mengelola produk, varian, stok, harga, dimensi, dan foto produk.

## Alur Bisnis

1. Admin/Owner membuka tab Produk: daftar varian (thumbnail, nama produk, ukuran, harga, stok, berat, dimensi).
2. Tambah produk: mengisi nama, deskripsi, varian (ukuran 300gr/500gr, harga, stok, berat, tinggi, diameter), dan mengunggah sampai 3 foto varian. Slug dibuat otomatis dari nama produk.
3. Edit: mengubah data produk/varian/foto; foto utama tidak boleh dikosongkan menjadi null.
4. Hapus: menghapus varian; bila varian terakhir dihapus, produk induk beserta fotonya dihapus.
5. Sistem membersihkan file foto lama yang tidak lagi dipakai pada perubahan/penghapusan.
6. Semua perubahan dicatat di audit log (create_product, update_product, delete_product).

## Aturan Bisnis

- Nama produk harus unik antar produk; ukuran varian harus unik dalam satu produk (tanpa membedakan huruf besar/kecil), baik saat tambah maupun ubah.
- Slug unik; dibuat otomatis.
- Harga dan stok berupa angka; berat dalam gram; tinggi & diameter dalam cm.
- Stok tidak boleh negatif.

## Kriteria Penerimaan

- Produk baru tampil di katalog dengan harga mulai dari varian termurah.
- Duplikat nama/ukuran ditolak.
- Hapus varian terakhir menghapus produk induk.
- Setiap mutasi tercatat di audit log.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
