# PRD-014 — Rekomendasi Bundling FP-Growth di Storefront

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-014` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pengunjung, Pelanggan, Owner, Sistem. |

## Ringkasan

Rekomendasi produk yang sering dibeli bersamaan ditampilkan di halaman detail produk (single) dan keranjang belanja (batch), berdasarkan aturan asosiasi hasil analisis FP-Growth.

## Alur Bisnis

1. Owner menjalankan analisis FP-Growth di dashboard (PRD-018) sehingga tersedia aturan asosiasi.
2. Pengunjung membuka detail produk: sistem memakai nama produk untuk mencari aturan yang relevan dan menampilkan produk yang direkomendasikan (maksimal 6), lengkap dengan harga, gambar, dan tingkat keyakinan (confidence).
3. Pelanggan membuka keranjang: sistem menerima daftar nama produk di keranjang dan mengembalikan maksimal 6 saran produk berstok yang belum ada di keranjang, dengan label "karena membeli ...".
4. Rekomendasi tidak memerlukan login dan dibatasi 30 permintaan per 60 detik.

## Aturan Bisnis

- Pencocokan dua arah: produk bisa berperan sebagai antecedent (A -> B) maupun consequent (B -> A); arah langsung diutamakan. Perbandingan nama tanpa membedakan huruf besar/kecil.
- Hanya produk yang memiliki stok yang ditampilkan.
- Label "karena membeli" hanya memuat produk yang memang ada di keranjang (irisan antecedent).
- Untuk keranjang, aturan yang semua antecedent-nya ada di keranjang diprioritaskan; duplikat produk digabung dengan confidence tertinggi.
- Aturan yang consequent-nya sudah ada di keranjang tidak disarankan ulang.

## Kriteria Penerimaan

- Produk yang hanya muncul sebagai consequent tetap mendapat rekomendasi.
- Maksimal 6 saran, tanpa produk yang sudah di keranjang, tanpa produk stok 0.
- Hasil sama untuk pencarian dengan huruf besar/kecil berbeda.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
