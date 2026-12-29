# PRD-007 — Kode Promo dan Diskon

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-007` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pelanggan, Owner, Sistem. |

## Ringkasan

Pelanggan memakai kode promo saat keranjang/checkout untuk memperoleh potongan; Owner mengelola kode promo (PRD-020). Kuota promo diklaim atomik saat pesanan dibuat.

## Alur Bisnis

1. Pelanggan memasukkan kode promo di keranjang (atau saat membuat pesanan).
2. Sistem memvalidasi: kode ada, aktif, sudah memasuki tanggal mulai, belum melewati tanggal akhir, kuota pemakaian belum habis, minimal belanja terpenuhi.
3. Sistem menghitung diskon:
   - tipe nominal: nilai diskon langsung;
   - tipe persentase: subtotal x nilai / 100, dibulatkan, dibatasi maksimal diskon bila diisi. Diskon tidak boleh melebihi subtotal.
4. Saat pesanan dibuat, sistem mengklaim satu kuota secara atomik (hanya berhasil bila promo aktif dan jumlah pemakaian masih di bawah batas). Bila klaim gagal, pesanan ditolak.
5. Kuota dikembalikan bila pesanan batal/kedaluwarsa atau di-refund sebelum barang dikirim.

## Aturan Bisnis

- Validasi promo terjadi dua lapis: saat pengecekan di keranjang dan saat pembuatan pesanan (kondisi bisa berubah di antara keduanya).
- Satu pesanan hanya memakai satu kode promo; kode disimpan bersama pesanan.
- Kuota berkurang tepat satu per pesanan berhasil, dan tidak dapat turun di bawah nol.
- Diskon maksimal adalah nilai total pesanan (subtotal), bukan termasuk ongkos kirim.
- Pengembalian kuota aman dipanggil berulang: hanya mengurangi bila jumlah pemakaian > 0.

## Kriteria Penerimaan

- Kode tidak aktif/kedaluwarsa/kuota habis/minimal belanja kurang ditolak dengan pesan masing-masing.
- Perhitungan persentase dengan maksimal diskon benar.
- Kuota bertambah saat checkout dan kembali saat batal.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
