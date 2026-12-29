# PRD-020 — Manajemen Kode Promo

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-020` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Owner, Sistem. |

## Ringkasan

Owner mengelola kode promo yang dapat dipakai pelanggan.

## Alur Bisnis

1. Owner membuka tab Pengaturan > Promo: daftar kode promo.
2. Tambah/Edit: kode (huruf kapital, angka, garis bawah; maks 50), tipe diskon (nominal/persentase), nilai diskon (1 sampai Rp999.999.999), maksimal diskon (untuk persentase), minimal belanja, batas pemakaian, tanggal mulai, tanggal berakhir, status aktif.
3. Hapus dengan konfirmasi.
4. Semua perubahan dicatat di audit log (create_promo, update_promo, delete_promo).

## Aturan Bisnis

- Kode unik dan otomatis dirapikan ke huruf kapital.
- Promo dipakai pelanggan sesuai aturan validasi PRD-007.
- Nilai diskon minimal 1; batas pemakaian 1-1.000.000 bila diisi; tanggal mengikuti format ISO.
- Promo tidak aktif/kedaluwarsa tidak dapat dipakai.

## Kriteria Penerimaan

- Kode duplikat ditolak.
- Promo baru langsung dapat divalidasi di keranjang sesuai aturannya.
- Menghapus promo tidak mempengaruhi pesanan lama yang sudah memakainya.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
