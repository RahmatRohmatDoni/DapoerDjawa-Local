# PRD-012 — Pembatalan Pesanan

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-012` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pelanggan, Admin, Owner, Sistem. |

## Ringkasan

Pembeli dapat membatalkan pesanan sebelum dibayar dan mengajukan pembatalan setelah dibayar; Admin/Owner memutuskan pengajuan dan dapat melakukan refund/retur. (Lihat juga BPMN §6.8.)

## Alur Bisnis

1. Pesanan draft/pending: pelanggan menekan "Batalkan Pesanan". Sistem mengubah status menjadi cancelled, mengembalikan stok tiap item dan kuota promo, serta (untuk pending) mengupayakan pembatalan transaksi Midtrans.
2. Pesanan paid: pelanggan menekan "Ajukan Pembatalan". Status menjadi cancel_requested; menunggu keputusan Admin/Owner.
3. Admin/Owner di dashboard mengubah status sesuai transisi yang diizinkan: draft -> pending/cancelled; pending -> paid/cancelled; paid -> shipped/delivered/cancelled/refunded; shipped -> delivered/returned; cancel_requested -> cancelled/paid.
4. Perubahan ke cancelled/refunded (dari draft/pending/paid/cancel_requested) atau returned (dari shipped) mengembalikan stok & kuota promo dalam satu transaksi; pending -> cancelled juga membatalkan transaksi Midtrans.
5. Penolakan pengajuan (cancel_requested -> paid) mengembalikan pesanan ke paid.
6. Setiap perubahan status dicatat di audit log (from -> to).

## Aturan Bisnis

- Pelanggan hanya dapat membatalkan pesanan miliknya dengan status draft/pending (atau mengajukan saat paid).
- Status terminal (delivered, cancelled, refunded, returned) terkunci.
- Refund dana dilakukan manual oleh Owner di luar sistem; sistem hanya mencatat status refunded.
- Perubahan status memakai penguncian optimistis (status harus sama dengan yang dibaca) sehingga dua perubahan bersamaan tidak menimpa satu sama lain.

## Kriteria Penerimaan

- Pembatalan draft/pending mengembalikan stok dan kuota promo.
- Pengajuan cancel_requested dapat disetujui (cancelled) atau ditolak (paid).
- Transisi tidak valid ditolak dengan pesan jelas.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
