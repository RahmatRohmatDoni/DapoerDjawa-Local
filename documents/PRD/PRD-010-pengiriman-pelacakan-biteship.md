# PRD-010 — Pengiriman dan Pelacakan Biteship

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-010` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Admin/Owner, Pelanggan, Sistem, Biteship, Kurir. |

## Ringkasan

Admin/Owner membuat pengiriman pesanan paid melalui Biteship, sistem menyimpan nomor resi, dan status pengiriman diperbarui otomatis dari notifikasi Biteship. Pembeli dapat melacak resi.

## Alur Bisnis

1. Admin/Owner menekan "Kirim" pada pesanan berstatus paid di dashboard.
2. Sistem memvalidasi kelayakan (status paid, belum ada nomor pengiriman, data penerima/alamat/kurir lengkap, kurir dikenali) dan mengunci permintaan pengiriman (kunci 5 menit; dilepas bila gagal) agar tidak terjadi pengiriman ganda.
3. Sistem mengirim data ke Biteship: asal toko (Balikpapan), penerima, tujuan, kurir & layanan, referensi nomor invoice, satu paket berisi nilai barang (total - ongkir), berat, dimensi, kategori makanan.
4. Biteship mengembalikan nomor pengiriman & nomor resi; sistem menyimpan keduanya, mengubah status menjadi shipped, mencatat audit log "create_shipment". Bila penyimpanan gagal setelah Biteship berhasil, nomor pengiriman tetap disimpan agar tidak membuat pengiriman kedua.
5. Notifikasi status dari Biteship (ditandatangani HMAC-SHA256, atau diverifikasi ulang ke Biteship bila rahasia webhook belum diatur) memetakan: confirmed/allocated/picking_up/picked/dropping_off/on_hold/in_transit/return_in_transit -> shipped; delivered -> delivered; cancelled/rejected -> cancelled; returned -> returned.
6. Pesanan berstatus terminal diabaikan. Stok dan kuota promo dikembalikan hanya saat menjadi cancelled/returned (return_in_transit belum dianggap final). Notifikasi shipped untuk status cancel_requested diabaikan.
7. Pelacakan manual dengan nomor resi tersedia untuk pelanggan/admin; bila hasil lacak menyatakan delivered, pesanan ditandai delivered.

## Aturan Bisnis

- Pengiriman hanya untuk pesanan paid; satu pesanan hanya satu pengiriman aktif.
- Kurir yang didukung: JNE, J&T, SiCepat, AnterAja, Ninja (ditambah alias IDE, POS, TIKA, Wahana).
- Berat/dimensi memakai hasil perhitungan saat finalisasi; fallback 340 g / 19x19x10 cm bila kosong.
- Mode simulasi lokal tersedia: membuat nomor pengiriman/resi palsu, memajukan status (picking_up, picked, in_transit, dropping_off, delivered, returned), dan riwayat pelacakan lokal.

## Kriteria Penerimaan

- Pesanan non-paid tidak dapat dikirimi.
- Permintaan ganda bersamaan hanya menghasilkan satu pengiriman.
- Notifikasi HMAC valid memperbarui status; tanda tangan salah ditolak (403).
- Retur (returned) mengembalikan stok; return_in_transit belum.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
