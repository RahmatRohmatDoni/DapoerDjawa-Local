# UI Design dan Alur Pengguna — DapoerDjawa

| Atribut | Keterangan |
| --- | --- |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Pemilik Usaha** | DapoerDjawa — UMKM Kue Kering, Balikpapan |
| **Cakupan** | Peta 30 halaman aplikasi, alur pengguna utama, storefront pembeli, halaman akun, dan dashboard Admin/Owner |

---

## 1. Peta 30 Halaman Aplikasi

| Kelompok | Daftar Halaman & Rute |
| --- | --- |
| **Publik (19 halaman)** | Beranda (`/`), Detail Produk (`/product/[id]`), Tentang (`/tentang`), Hampers (`/hampers`), Hampers Lebaran (`/hampers-lebaran`), Hampers Natal (`/hampers-natal`), Hampers Imlek (`/hampers-imlek`), Kue Kering (`/kue-kering`), Delivery Balikpapan (`/delivery-balikpapan`), Panduan (`/panduan/cara-menyimpan-kue-kering`, `/panduan/kue-kering-tahan-berapa-lama`, `/panduan/kue-kering-untuk-hajatan`, `/panduan/kue-kering-khas-kalimantan-timur`), FAQ (`/faq`), Kontak (`/contact`), Kebijakan Privasi (`/privacy-policy`), Syarat & Ketentuan (`/terms-conditions`), Kebijakan Pengembalian (`/return-policy`), Offline (`/offline`) |
| **Akun (6 halaman)** | Login (`/login`), Register (`/register`), Lupa Password (`/forgot-password`), Ubah Password (`/update-password`), Profil & Buku Alamat (`/profile`), Undangan Admin (`/invite`) |
| **Transaksi (4 halaman)** | Keranjang (`/cart`), Checkout (`/checkout`), Status Pesanan (`/order-success`), Riwayat Pesanan (`/orders`) |
| **Pengelola (1 halaman, 5 tab)** | Dashboard (`/dashboard`): Ringkasan, Pesanan, Katalog Produk, Pengaturan Toko, Log Aktivitas |

> Halaman publik dapat diakses tanpa login. Keranjang, checkout, riwayat, profil, dan dashboard memerlukan login (dashboard khusus Admin/Owner).

---

## 2. Alur Pengguna Utama

- **Alur Belanja:** Beranda → Detail Produk → Tambah ke Keranjang → Keranjang (opsional kode promo) → Buat Pesanan (`draft`) → Checkout (alamat & kurir) → Bayar Sekarang:
  - Total Rp0 (promo 100%) → langsung ke Status Pesanan (`paid`).
  - Total > Rp0 → popup Midtrans Snap → Status Pesanan → Riwayat Pesanan → Ulasan produk.
- **Alur Registrasi:** Register (nama, email `@gmail.com`, password) → OTP 6 digit → verifikasi pada form yang sama → masuk otomatis → Beranda (kirim ulang OTP setelah 60 detik).
- **Alur Lupa Password:** Lupa Password → email → tautan reset → Ubah Password → Login.
- **Alur Riwayat & Pembatalan:** Riwayat Pesanan → Detail Pesanan → Lanjutkan Pembayaran (`draft`/`pending`) / Batalkan Pesanan (`draft`/`pending`) / Ajukan Pembatalan (`paid`) / Lacak Paket (`shipped`) / Unduh Invoice PDF.
- **Alur Dashboard:**
  - **Owner:** Ringkasan *(default)*, Pesanan, Katalog Produk, Pengaturan Toko, Log Aktivitas.
  - **Admin:** Pesanan *(default)*, Katalog Produk.

---

## 3. Halaman Pembeli

### Beranda (`/`)
- Navigasi responsif sesuai peran (lencana jumlah keranjang, profil/masuk, tautan Dashboard untuk Admin/Owner).
- Hero carousel dari data banner aktif (`sort_order`).
- Daftar kartu produk (foto, nama, harga mulai dari varian termurah).
- Footer (kontak, tautan navigasi & legal), tombol kembali ke atas, dan pemberitahuan cookie.

### Detail Produk (`/product/[id]`)
- Breadcrumb (`Beranda > Produk > Nama Produk`).
- Galeri foto, nama, deskripsi, pilihan varian (`300gr`/`500gr`), indikator stok 3 status (*Tersedia*, *Stok Terbatas*, *Habis*), tombol salin tautan, kontrol jumlah `+/-`, tombol *"Tambah ke Keranjang"*.
- Modal konfirmasi setelah tambah ke keranjang (*Lanjut Belanja* / *Ke Keranjang*).
- Daftar ulasan & rating bintang (hapus oleh pemilik; balas/hapus oleh Admin/Owner).
- Rekomendasi produk terkait dari FP-Growth (maks 6).

### Keranjang (`/cart`)
- Daftar item (foto, nama, ukuran, harga satuan, kontrol `+/-`, subtotal, hapus). Menurunkan jumlah tetap boleh hingga 1 walau stok di bawah qty keranjang; menaikkan dibatasi stok.
- Input kode promo (maks 50 karakter) + tombol *"Terapkan"*, rincian diskon & total, tombol *"Buat Pesanan"*.
- Saran bundling FP-Growth: maks 6 produk berstok yang belum ada di keranjang.

### Checkout (`/checkout`)
- Khusus pesanan `draft`/`pending` milik pengguna.
- Ringkasan pesanan (item, subtotal, diskon, ongkir, total), pemilih alamat dari buku alamat, pencarian area tujuan, pilihan kurir Biteship (JNE, J&T, SiCepat, AnterAja, Ninja), catatan pembeli, dan tombol *"Bayar Sekarang"*.

### Status Pesanan (`/order-success`)
- Menampilkan status & nomor invoice: berhasil (`paid`/`shipped`/`delivered`), menunggu (`pending`/`draft`), pengajuan pembatalan (`cancel_requested`), dan batal/refund/retur (`cancelled`/`refunded`/`returned`).
- Jika gagal memuat data, tampil pesan *"Gagal Memuat Status Pesanan"* dengan tautan ke Riwayat Pesanan.

### Riwayat Pesanan (`/orders`)
- Daftar pesanan dengan filter tab status (*Semua, Belum Bayar, Diproses, Dikirim, Selesai, Dibatalkan*).
- Modal detail: item pesanan, info pengiriman & pelacakan resi, rincian harga, **Unduh Invoice PDF** (termasuk data pembeli), Lanjutkan Pembayaran, Batalkan / Ajukan Pembatalan.

---

## 4. Halaman Akun

- **Login (`/login`):** Email, password, tombol Masuk, tautan Lupa Password & Register.
- **Register (`/register`):** 2 langkah dalam 1 halaman (form registrasi → input OTP 6 digit dengan cooldown kirim ulang 60 detik).
- **Lupa Password (`/forgot-password`) & Ubah Password (`/update-password`):** Kirim tautan reset dan atur password baru.
- **Profil (`/profile`):** Edit nama & nomor HP (format Indonesia), ubah kata sandi, logout, serta manajemen buku alamat (tambah/ubah/hapus, jadikan default, pencarian wilayah).
- **Undangan Admin (`/invite`):** Form atur password pertama kali dari tautan undangan admin.

---

## 5. Halaman Pengelola (`/dashboard`)

- **Tab Ringkasan (Owner):** Pemilih periode (*Bulan Ini / Tahun Ini / Semua Waktu*), 4 kartu KPI, grafik pendapatan, *Produk Terlaris — Top 5* (mengikuti periode terpilih), panel FP-Growth (parameter `minSupport` 1%–50%, `minConfidence` 10%–100%, visualisasi 8 langkah, kartu bundling aktif), dan ekspor laporan PDF per periode.
- **Tab Pesanan (Admin & Owner):** Filter status, pencarian (invoice/nama/telepon), pagination 10/halaman, realtime SSE, modal detail dengan aksi *Atur Pengiriman*, *Lacak Paket* (otomatis scroll & toast), *Tandai Lunas*, *Tandai Selesai*, *Tandai Refund*, *Tandai Diretur*, *Tolak Pembatalan*, *Setujui/Batalkan Pesanan*, serta tombol simulasi pada mode `mock`.
- **Tab Katalog Produk (Admin & Owner):** Tabel per varian, form tambah/edit terpadu (produk + varian + 3 foto), hapus varian/produk dengan konfirmasi.
- **Tab Pengaturan Toko (Owner):** Manajemen Hero Banner (CRUD), Kode Promo (CRUD), dan Tim Admin (undang, ubah nama, promosi/demosi role).
- **Tab Log Aktivitas (Owner):** Filter `entity_type` (`semua`, `order`, `product`, `admin`, `promo`, `banner`), tabel 5 kolom, pagination 20/halaman.
