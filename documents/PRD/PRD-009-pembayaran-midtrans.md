# PRD-009 — Pembayaran Midtrans

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-009` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pelanggan, Sistem, Midtrans. |

## Ringkasan

Pembayaran pesanan pending melalui Midtrans Snap dan konfirmasi otomatis lewat notifikasi pembayaran (webhook) yang terverifikasi.

## Alur Bisnis

1. Pelanggan menekan "Bayar" pada pesanan pending; sistem meminta token pembayaran Midtrans Snap dengan nominal = total pesanan.
2. Popup Midtrans Snap tampil; pelanggan memilih metode (virtual account bank, e-wallet, QRIS, kartu, dan metode lain) dan menyelesaikan pembayaran.
3. Midtrans mengirim notifikasi pembayaran. Sistem:
   - **(a)** memverifikasi tanda tangan SHA-512 (order_id + status_code + gross_amount + server key) secara timing-safe;
   - **(b)** mencocokkan nominal notifikasi dengan total pesanan;
   - **(c)** memetakan status: capture + fraud accept / settlement -> paid; capture + fraud deny, cancel, deny, expire -> cancelled; refund, chargeback -> refunded;
   - **(d)** mengabaikan notifikasi untuk pesanan berstatus terminal, kecuali notifikasi refund/chargeback (termasuk untuk pesanan delivered), dan mengabaikan partial_refund (hanya dicatat);
   - **(e)** mengubah status pesanan secara atomik dan mencatat metode pembayaran (bank_transfer dengan nomor VA bank -> "{BANK} Virtual Account"; echannel -> "Mandiri Bill Payment").
4. Notifikasi yang nominalnya tidak cocok ditolak (403) dan dicatat sebagai anomali.
5. Pembatalan transaksi pending diupayakan ke layanan Midtrans (best-effort; bila transaksi belum ada atau tidak dapat dibatalkan, kegagalan diabaikan agar perubahan status tetap berhasil).

## Aturan Bisnis

- Token pembayaran hanya dibuat untuk pesanan pending milik pelanggan dan total > 0.
- Notifikasi valid tetapi status pesanan sudah terminal tidak mengubah data; refund/chargeback pada pesanan delivered tetap diproses ke refunded.
- Stok tidak dikurangi ulang saat paid (sudah dicadangkan saat checkout).
- Stok dan kuota promo dikembalikan saat pending -> cancelled dan paid/cancel_requested -> refunded (tidak untuk delivered).
- Mode simulasi lokal (tanpa Midtrans) tersedia untuk demonstrasi: pelanggan dapat mensimulasikan settlement, pending, expire, cancel, dan refund. Mode simulasi hanya aktif saat mode mock.

## Kriteria Penerimaan

- Notifikasi dengan tanda tangan salah ditolak 403.
- Nominal tidak cocok ditolak tanpa mengubah status.
- Settlement valid mengubah pesanan pending menjadi paid beserta metode pembayaran.
- Expire mengubah status menjadi cancelled dan mengembalikan stok.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
