# PRD-017 — Dashboard Analitik dan Laporan PDF

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-017` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Owner, Sistem. |

## Ringkasan

Owner memantau performa penjualan dan ekspor laporan ke PDF.

## Alur Bisnis

1. Owner membuka tab Ringkasan (hanya owner).
2. Sistem menampilkan KPI: pendapatan, jumlah pesanan, jumlah aturan bundling aktif, total produk.
3. Owner memilih periode: Bulan Ini, Tahun Ini, atau Semua Waktu. Angka KPI, produk terlaris, dan grafik menyesuaikan periode; sistem juga menyediakan ringkasan hari ini, 7 hari, 30 hari.
4. Grafik pendapatan per periode ditampilkan; produk terlaris memuat gambar, nama, jumlah terjual, harga.
5. Owner mengekspor laporan PDF (KPI, ringkasan periode, produk terlaris, daftar bundling) dengan footer per halaman.

## Aturan Bisnis

- Dasar perhitungan: pesanan berstatus delivered.
- Zona waktu memakai WITA (Asia/Makassar, UTC+8); batas hari dihitung pada 00:00 WITA.
- Periode tidak dikenal diperlakukan sebagai "semua waktu"; cache dipisahkan per periode.
- Harga produk terlaris memakai harga terbaru pada pesanan.

## Kriteria Penerimaan

- Angka KPI berbeda sesuai periode yang dipilih.
- Produk terlaris terurut dari jumlah terjual terbanyak.
- Laporan PDF dapat diunduh dan isinya sama dengan dashboard.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
