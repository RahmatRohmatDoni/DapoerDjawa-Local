# PRD-011 — Riwayat Pesanan dan Invoice PDF

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-011` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pelanggan, Sistem. |

## Ringkasan

Pelanggan melihat seluruh pesanan atas namanya, detail tiap pesanan, status, pengiriman, dan mengunduh invoice PDF.

## Alur Bisnis

1. Pelanggan membuka halaman riwayat pesanan: daftar pesanan (nomor invoice, tanggal, status, total, tombol detail) dengan filter tab status.
2. Pelanggan membuka detail pesanan: daftar item (gambar, nama, ukuran, jumlah, harga), informasi pengiriman (alamat, kurir, nomor resi), rincian harga (subtotal, diskon, ongkir, total), dan aksi yang tersedia sesuai status.
3. Pelanggan mengunduh invoice PDF berisi identitas toko, nomor invoice, data pembeli, item, rincian biaya, dan status.
4. Aksi sesuai status: "Lanjutkan Pembayaran" untuk draft/pending (termasuk total Rp0), "Batalkan Pesanan"/"Ajukan Pembatalan" (PRD-012), "Lacak Paket" untuk shipped.
5. Pesanan milik pengguna lain tidak dapat dilihat (respons tidak ditemukan).

## Aturan Bisnis

- Halaman status pesanan setelah pembayaran menampilkan status sesuai hasil: berhasil (paid), menunggu (pending), pengajuan pembatalan (cancel_requested), gagal (cancelled/refunded/returned).
- Riwayat hanya memuat pesanan milik pengguna yang masuk.
- Bila sesi berakhir, pengguna diminta masuk kembali (bukan ditampilkan sebagai daftar kosong).

## Kriteria Penerimaan

- Semua pesanan pengguna tampil dengan status yang benar.
- Detail hanya menampilkan aksi yang valid untuk status tersebut.
- Invoice PDF dapat diunduh dan memuat data pesanan.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
