# PRD-024 — SEO, PWA, dan Kesiapan Akses Publik

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-024` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pengunjung, Sistem, mesin pencari. |

## Ringkasan

Membantu calon pembeli menemukan situs melalui mesin pencari dan memudahkan akses ulang lewat perangkat.

## Alur Bisnis

1. Sistem menyediakan peta situs (sitemap) berisi halaman publik utama, aturan perayapan (robots), dan umpan RSS untuk artikel panduan.
2. Halaman produk dan artikel panduan dilengkapi judul, deskripsi, dan data terstruktur yang sesuai untuk mesin pencari; halaman privat (keranjang, checkout, riwayat, profil, dashboard) tidak diindeks.
3. Sistem mengirim pemberitahuan perubahan URL ke layanan IndexNow saat diaktifkan.
4. Situs dapat dipasang ke layar utama perangkat (PWA) dan menampilkan halaman khusus saat koneksi terputus.
5. Halaman atau alamat yang tidak ditemukan menampilkan halaman 404 yang ramah dan tautan kembali.

## Aturan Bisnis

- Alamat situs mengikuti domain produksi (dapoerdjawa.my.id).
- Hanya halaman publik yang masuk sitemap; halaman transaksi pribadi dikecualikan.
- Pemberitahuan IndexNow hanya berjalan bila kunci layanan diatur; kegagalannya tidak mengganggu pengguna.
- Halaman offline tetap memuat identitas toko dan tautan utama.

## Kriteria Penerimaan

- Sitemap dan RSS valid serta berisi URL yang benar.
- robots.txt melarang halaman privat.
- Manifest dan halaman offline tersedia.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
