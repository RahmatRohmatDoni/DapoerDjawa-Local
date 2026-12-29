# PRD-008 — Checkout dan Finalisasi Pesanan

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-008` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pelanggan, Sistem, Biteship. |

## Ringkasan

Pelanggan mengubah keranjang menjadi pesanan draft, lalu melengkapi data pengiriman dan memilih kurir; sistem memverifikasi ongkir dan menghasilkan total akhir.

## Alur Bisnis (Pembuatan Pesanan)

1. Pelanggan menekan "Buat Pesanan" dari keranjang.
2. Sistem mengambil item keranjang beserta harga & stok terkini; keranjang kosong ditolak.
3. Sistem mencadangkan stok tiap varian secara atomik; bila satu gagal, seluruh pencadangan dibatalkan dan pesanan tidak dibuat.
4. Bila kode promo dipakai, kuota diklaim dan diskon dihitung.
5. Sistem membuat nomor invoice unik INV-{waktu}-{8 karakter}, menyimpan pesanan draft (subtotal, diskon, total awal, kode promo, salinan item), dan menghapus item keranjang yang dipesan.
6. Pesanan yang sudah dicek ulang keranjangnya tidak dapat diserobot oleh perubahan keranjang bersamaan.

## Alur Bisnis (Finalisasi)

7. Pelanggan membuka halaman pembayaran untuk pesanan draft/pending miliknya.
8. Pelanggan memilih alamat (dari buku alamat atau isian baru) dan kurir dari tarif Biteship.
9. Saat menekan "Bayar Sekarang", sistem memvalidasi kelengkapan data dan status pesanan, menghitung ulang berat & dimensi paket, meminta tarif resmi Biteship, mencocokkan kurir dan tarif (toleransi selisih Rp1), lalu menghitung total akhir = subtotal - diskon + ongkir.
10. Total Rp0: pesanan langsung paid dengan metode "Promo (Gratis)". Total > Rp0: pesanan menjadi pending dan dilanjutkan ke pembayaran (PRD-009). Bila pesanan sudah pending dan total berubah, transaksi pembayaran lama harus berhasil dibatalkan lebih dulu.

## Aturan Bisnis

- Berat paket = berat varian (bawaan 340 g) x jumlah + 100 g kardus + 30 g bubble per toples.
- Dimensi paket: diameter varian (bawaan 9 cm) + 1 cm jarak; jumlah kolom = akar kuadrat dari toples per lapis; lapis = 1 bila <= 4 toples, selain itu 2 lapis; panjang/lebar/tinggi ditambah padding 4 cm; tinggi = tinggi varian (bawaan 7 cm) x lapis + 4 cm.
- Data pengiriman wajib: nama, telepon, alamat, kota, kode pos 5 digit, area tujuan, kurir.
- total akhir tidak pernah negatif.
- Sinkronisasi profil saat finalisasi hanya mengisi field yang masih kosong.

## Kriteria Penerimaan

- Keranjang kosong / stok tidak cukup / promo gagal -> pesanan tidak dibuat, stok tidak berubah.
- Total akhir dan ongkir sama dengan tarif resmi; selisih > Rp1 ditolak.
- Draft lebih dari 30 menit dibatalkan otomatis.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
