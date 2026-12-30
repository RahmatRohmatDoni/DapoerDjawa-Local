# PRD-006 — Keranjang Belanja

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-006` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pelanggan, Sistem. |

## Ringkasan

Pelanggan mengumpulkan produk di keranjang sebelum membuat pesanan.

## Alur Bisnis

1. Pelanggan memilih varian dan jumlah lalu menekan "Tambah ke Keranjang".
2. Sistem menambah item baru atau menambah jumlah bila item yang sama sudah ada.
3. Pelanggan membuka keranjang: daftar item (foto, nama, ukuran, harga satuan, jumlah, subtotal), kontrol tambah/kurangi jumlah, hapus item, kode promo, dan total belanja.
4. Pelanggan menekan "Buat Pesanan" untuk lanjut ke checkout (lihat PRD-008).

## Aturan Bisnis

- Jumlah per item 1 sampai 999.
- Saat menambah atau menaikkan jumlah, jumlah tidak boleh melebihi stok varian; pesan menyebutkan sisa stok.
- Menurunkan jumlah selalu diperbolehkan walau stok varian sudah turun di bawah jumlah keranjang (mis. stok menjadi 3 sementara keranjang berisi 5), agar pelanggan dapat menyesuaikan jumlah; kenaikan tetap dibatasi stok.
- Satu varian hanya muncul satu kali per keranjang pelanggan.
- Jumlah item keranjang (total kuantitas) ditampilkan sebagai lencana keranjang.

## Kriteria Penerimaan

- Item yang sama menambah jumlah, bukan duplikat baris.
- Jumlah melebihi stok ditolak dengan pesan.
- Menghapus item menghapusnya dari keranjang pengguna tersebut.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
