# Business Process — DapoerDjawa (As-Is & To-Be)

| Atribut | Keterangan |
| --- | --- |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Pemilik Usaha** | DapoerDjawa — UMKM Kue Kering, Balikpapan |
| **Cakupan** | Analisis Proses Bisnis As-Is & To-Be |

Dokumen ini membandingkan alur operasional DapoerDjawa sebelum (*As-Is*) dan sesudah (*To-Be*) implementasi platform e-commerce, termasuk kelemahan proses manual, perbaikan sistem, dan ringkasan perbandingan.

---

## 1. Proses Bisnis As-Is (Sebelum Sistem)

1. Pelanggan menghubungi DapoerDjawa melalui WhatsApp, telepon, atau marketplace (Shopee, Tokopedia) untuk membeli produk.
2. Pemilik memeriksa stok secara manual dan menginformasikan harga.
3. Pelanggan menyampaikan pesanan (jenis, jumlah, ukuran) melalui chat.
4. Pemilik mencatat pesanan di buku/spreadsheet, menghitung total harga secara manual, dan memberi nomor rekening transfer.
5. Pelanggan melakukan transfer bank dan mengirim bukti transfer.
6. Pemilik memverifikasi pembayaran secara manual lewat internet banking.
7. Pemilik mengemas produk dan menghubungi kurir secara terpisah untuk pickup atau drop-off.
8. Pemilik mengirim nomor resi ke pelanggan via WhatsApp (pesanan langsung) atau menginput resi di marketplace.
9. Pelanggan melacak pengiriman secara mandiri melalui situs kurir.

### Kelemahan Proses Manual
- Tidak ada katalog online milik sendiri; marketplace memotong komisi, sedangkan via WhatsApp pelanggan harus bertanya satu per satu.
- Rawan kesalahan pencatatan manual terutama saat volume pesanan tinggi.
- Tidak ada sistem stok real-time sehingga rawan *overselling*.
- Verifikasi pembayaran lambat dan manual.
- Riwayat pesanan tersebar di Shopee, Tokopedia, dan WhatsApp — tidak terpusat.
- Pemilik menangani semuanya sendiri tanpa delegasi.
- Tidak ada data analitik untuk pengambilan keputusan bisnis.

---

## 2. Proses Bisnis To-Be (Setelah Sistem)

1. Pelanggan mengakses situs DapoerDjawa, menelusuri katalog produk lengkap dengan foto, deskripsi, harga, ketersediaan stok, dan ulasan.
2. Pelanggan mendaftar dengan email `@gmail.com` dan memverifikasi kepemilikan email lewat kode OTP 6 digit (berlaku 10 menit), lalu login dengan email & password. Lupa password ditangani via tautan reset (berlaku 30 menit).
3. Pelanggan memilih produk, memilih varian (`300gr`/`500gr`), menentukan jumlah, dan menambahkan ke keranjang. Saran bundling hasil analisis **FP-Growth** ditampilkan di keranjang.
4. Pelanggan menekan **"Buat Pesanan"**. Dalam satu transaksi atomik, sistem memeriksa keranjang tidak kosong, mencadangkan stok setiap item, mengklaim kuota kode promo bila dipakai, membuat pesanan berstatus `draft` dengan nomor invoice unik (`INV-{waktu}-{8 karakter}`), lalu mengosongkan keranjang. Bila satu item gagal, seluruh proses dibatalkan.
5. Pelanggan memilih alamat dari buku alamat (atau mengisi baru), lalu memilih kurir dan layanan (JNE, J&T, SiCepat, AnterAja, Ninja) berdasarkan tarif & estimasi dari **Biteship**.
6. Pelanggan memfinalisasi pesanan. Sistem menghitung ulang berat & dimensi paket otomatis (berat varian bawaan 340 g + kardus 100 g + bubble 30 g/toples; maks 2 lapis; jarak antar toples 1 cm; padding 4 cm), memverifikasi ulang tarif kurir (toleransi selisih Rp1), lalu menghitung total akhir `= max(0, subtotal - diskon + ongkir)`. Bila total Rp0 (promo 100%), pesanan langsung berstatus `paid` dengan metode `"Promo (Gratis)"`.
7. Untuk total > Rp0, pelanggan membayar lewat popup **Midtrans Snap** (Virtual Account, e-wallet, QRIS, kartu, dll.). Token hanya diterbitkan untuk pesanan `pending` milik pelanggan tersebut.
8. Midtrans mengirim notifikasi pembayaran (webhook). Sistem memverifikasi tanda tangan **SHA-512** secara timing-safe, mencocokkan nominal pembayaran dengan total pesanan, lalu mengubah status ke `paid` dan mencatat metode bayar (mis. `BCA Virtual Account`, `Mandiri Bill Payment`). Jika kedaluwarsa/dibatalkan/ditolak, status menjadi `cancelled` serta stok & kuota promo dikembalikan.
9. Admin/Owner memproses pesanan `paid` di dashboard lalu menekan **"Atur Pengiriman"**. Sistem mengunci permintaan (5 menit anti-ganda), mengirim data paket ke Biteship, menyimpan ID pengiriman & nomor resi, dan mengubah status ke `shipped`.
10. Biteship mengirim notifikasi status pengiriman (webhook terverifikasi **HMAC-SHA256**). Sistem memperbarui status (`shipped` / `delivered` / `cancelled` / `returned`). Pengembalian paket (`returned`) atau pembatalan mengembalikan stok & kuota promo; `return_in_transit` belum dianggap final. Pelacakan resi manual tetap tersedia.
11. Pelanggan memantau riwayat & status pesanan, mengunduh **Invoice PDF**, membatalkan pesanan (`draft`/`pending`), mengajukan pembatalan (`paid`), dan menulis ulasan produk (1 ulasan per produk per akun).
12. Owner memantau performa melalui dashboard analitik (periode *Bulan Ini* / *Tahun Ini* / *Semua Waktu* serta ringkasan *Hari Ini* / *7 Hari* / *30 Hari*), menjalankan analisis **FP-Growth**, mengelola promo & banner, serta memantau seluruh aktivitas administratif di **Audit Log**.

### Catatan Aturan Bisnis Penting
- **Keranjang**: jumlah per item `1–999`, tidak boleh melebihi stok saat menambah/menaikkan jumlah; menurunkan jumlah tetap diizinkan walau stok sudah berkurang.
- **Draft Kedaluwarsa**: pesanan `draft` yang tidak difinalisasi dalam 30 menit dibatalkan otomatis (dicek tiap 5 menit, maks 50 pesanan/putaran), stok & kuota promo dikembalikan.
- **Kode Promo**: huruf kapital, angka, dan garis bawah; tipe nominal atau persentase (dengan batas maksimal opsional); rentang tanggal, kuota pemakaian, minimal belanja; klaim kuota atomik saat checkout.
- **Peran**: `guest`, `user`, `admin`, dan `owner` dengan pemisahan hak akses tegas.
- **Mode Simulasi Lokal (`mock`)**: pembayaran & pengiriman dapat dijalankan offline penuh tanpa Midtrans/Biteship untuk demonstrasi.

---

## 3. Ringkasan Perbandingan As-Is vs To-Be

| Aspek | As-Is (Sebelum Sistem) | To-Be (Setelah Sistem) |
| --- | --- | --- |
| **Kanal penjualan** | Marketplace (Shopee, Tokopedia), WhatsApp, telepon | Situs e-commerce sendiri (DapoerDjawa) |
| **Katalog produk** | Bertanya via chat / platform pihak ketiga | Katalog online 24/7 (foto, harga, stok, ulasan) |
| **Stok** | Pengecekan manual, rawan *overselling* | Pencadangan stok atomik saat checkout; kembali saat batal/kedaluwarsa/retur |
| **Pencatatan pesanan** | Buku / spreadsheet manual | Pesanan `draft` terstruktur dengan nomor invoice otomatis |
| **Promo & diskon** | Tidak terstandarisasi | Validasi & klaim kuota promo atomik + pengelolaan terpusat |
| **Pembayaran** | Transfer bank manual + cek bukti transfer | Midtrans Snap + verifikasi webhook SHA-512 timing-safe & cek nominal |
| **Pengiriman** | Koordinasi kurir terpisah, resi dikirim via WA | Biteship terintegrasi, dimensi & tarif otomatis, webhook status |
| **Pelacakan pesanan** | Pelanggan lacak mandiri di web kurir | Halaman riwayat pesanan + pelacakan resi langsung |
| **Analitik & rekomendasi** | Tidak ada data analitik | Dashboard analitik + rekomendasi bundling FP-Growth |
| **Delegasi tugas** | Semua ditangani pemilik | Peran Admin & Owner dengan pemisahan hak akses (RBAC) |
| **Transparansi** | Tidak ada audit trail | Audit log seluruh aktivitas administratif |
| **Konten & informasi** | Tidak ada | Halaman konten, panduan, FAQ, dan legal terpusat |

---

> Alur rinci per skenario (notasi BPMN) tersedia di [BPMN - DapoerDjawa.md](../BPMN/BPMN%20-%20DapoerDjawa.md) dan diagram Camunda di [BPMN Camunda.bpmn](../BPMN/BPMN%20Camunda.bpmn).
