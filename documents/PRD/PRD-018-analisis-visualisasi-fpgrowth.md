# PRD-018 — Analisis dan Visualisasi FP-Growth

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-018` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Owner, Sistem. |

## Ringkasan

Owner menjalankan analisis asosiasi produk (FP-Growth) dari data pesanan selesai dan melihat visualisasi 8 langkah prosesnya.

## Alur Bisnis

1. Owner membuka tab Ringkasan, panel "Rekomendasi Bundling", lalu menekan "Jalankan FP-Growth".
2. Owner mengatur minSupport (1%-50%, bawaan 3%) dan minConfidence (10%-100%, bawaan 50%).
3. Sistem mengambil maksimal 10.000 pesanan delivered terbaru, menjalankan 8 langkah FP-Growth, membentuk aturan (support >= minSupport, confidence >= minConfidence, lift > 1,0), menyaring maksimal 10 aturan (maksimal 5 aturan 3-itemset, sisanya 2-itemset), mengganti aturan lama dalam satu transaksi, dan membersihkan cache.
4. Bila tidak ada pesanan delivered, aturan lama dihapus dan cache dibersihkan.
5. Owner melihat visualisasi 8 langkah (accordion) dan daftar bundling aktif (maksimal 5 trio + pasangan hingga 10 kartu).
6. Hasil aturan dipakai rekomendasi storefront (PRD-014).

## Aturan Bisnis

- Hanya Owner yang dapat menjalankan (3 permintaan per 60 detik).
- Parameter di luar rentang ditolak; nilai kosong memakai bawaan.
- Transaksi per pesanan memakai nama produk unik; pesanan tanpa item dilewati.
- Bila perhitungan tidak menghasilkan apa pun karena parameter tidak valid, aturan lama tidak dihapus.

## Kriteria Penerimaan

- Aturan tersimpan dan muncul di daftar bundling.
- Angka support/confidence/lift benar terhadap data uji.
- Menjalankan ulang mengganti aturan lama tanpa menyisakan duplikat.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
