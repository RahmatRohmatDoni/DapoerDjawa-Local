# PRD-015 — Manajemen Pesanan Admin

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-015` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Admin, Owner, Sistem. |

## Ringkasan

Admin/Owner memantau seluruh pesanan, memfilter, dan memproses status pesanan di dashboard.

## Alur Bisnis

1. Admin/Owner membuka tab Pesanan: daftar pesanan (invoice, nama pelanggan, tanggal, status, total) dengan filter status dan pencarian (invoice, nama, telepon) serta pagination.
2. Detail pesanan menampilkan item, info pengiriman, dan rincian harga.
3. Aksi per status: "Atur Pengiriman" (paid -> membuat pengiriman Biteship), "Lacak Paket" (shipped, hasil delivered menandai delivered), "Tandai Selesai" (shipped -> delivered), "Tolak Pembatalan" (cancel_requested -> paid), "Batalkan"/"Setujui Pembatalan" (-> cancelled).
4. Perubahan status lain (refunded, pending -> paid, shipped -> returned) dilakukan lewat aksi ubah status sesuai aturan transisi PRD-012.
5. Semua perubahan status tercatat di audit log.

## Aturan Bisnis

- Hanya Admin/Owner yang dapat mengakses seluruh pesanan.
- Transisi status mengikuti daftar yang diizinkan; status terminal tidak dapat diubah.
- Pembatalan/refund/retur dari status tertentu mengembalikan stok & kuota promo (lihat PRD-012).
- Pagination bawaan 20 per halaman, maksimal 100.

## Kriteria Penerimaan

- Filter dan pencarian mengembalikan data yang sesuai.
- Aksi hanya tersedia untuk status yang tepat.
- Perubahan status tercatat lengkap (dari -> ke).

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
