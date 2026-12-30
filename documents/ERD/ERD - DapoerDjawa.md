DOKUMEN INTERNAL

# Entity Relationship Diagram

**ERD - DapoerDjawa · Model Data Sistem**

Diagram relasi antarentitas basis data DapoerDjawa beserta kamus data: 18 tabel, 178 kolom,
16 relasi kunci asing, 9 keunikan data, dan enam referensi logis yang dijaga aplikasi.

| | |
|---|---|
| VERSI | 1.0 |
| TANGGAL | 28 Desember 2026 |
| PEMILIK USAHA | DapoerDjawa - UMKM Kue Kering, Balikpapan |
| CAKUPAN | Model data: 18 tabel, 178 kolom, 16 relasi kunci asing, kamus data, aturan integritas |

> File PDF asli tersimpan di `../_pdf-backup/ERD/ERD - DapoerDjawa.pdf`. Dokumen Markdown ini adalah referensi utama model data sistem.

## Daftar Isi

1. Pendahuluan
   1.1 Tujuan dan Ruang Lingkup · 1.2 Sumber Data · 1.3 Konvensi Notasi · 1.4 Ringkasan Model Data
2. ERD Global
3. ERD per Domain (3.1 Akun & Keamanan · 3.2 Katalog, Keranjang & Ulasan · 3.3 Pesanan, Pembayaran & Pengiriman ·
   3.4 Konten, Analitik & Audit)
4. Kamus Data
5. Daftar Relasi (5.1 Kunci Asing · 5.2 Referensi Logis)
6. Aturan Integritas dan Catatan Desain

## 1. Pendahuluan

### 1.1 Tujuan dan Ruang Lingkup

Dokumen ini memuat model data relasional sistem DapoerDjawa: 18 tabel yang menopang proses bisnis toko
kue kering, mulai dari akun, katalog, keranjang, pemesanan, pembayaran, pengiriman, ulasan, analitik FP-Growth,
sampai pencatatan audit. Semua nama tabel, kolom, kunci, indeks, dan relasi disalin dari skema dan migrasi basis
data yang dipakai aplikasi berjalan.

### 1.2 Sumber Data

- skema model data aplikasi — 18 model, 178 kolom, relasi, indeks
- migrasi `20261215063702_init_sqlite` — DDL: CREATE TABLE, FOREIGN KEY, CONSTRAINT, INDEX
- basis data aplikasi (SQLite) — data berjalan untuk verifikasi struktur

### 1.3 Konvensi Notasi (Crow's Foot)

- `||` satu dan hanya satu; `|o` nol atau satu; `|{` satu atau banyak; `o{` nol atau banyak.
- Garis penuh = relasi kunci asing; garis putus-putus = referensi logis tanpa kunci asing (Bab 5.2).
- PK kunci utama (tebal), FK kunci asing (miring), U kolom unik; tipe abu-abu = boleh NULL.
- Warna kepala tabel: biru tua (akun & keamanan), hijau (katalog & ulasan), cokelat (pesanan & pengiriman),
  ungu (penunjang: promo, konten, wilayah, analitik, audit).

### 1.4 Ringkasan Model Data

| No | Tabel | Entitas | Kolom | Kunci utama | Isi singkat |
|---:|---|---|---:|---|---|
| 1 | `users` | User | 13 | `id_user` | Akun pengguna (user/admin/owner) dan kredensial login. |
| 2 | `auth_sessions` | AuthSession | 8 | `id` | Sesi login aktif per perangkat (refresh token). |
| 3 | `otp_codes` | OtpCode | 9 | `id` | Kode OTP verifikasi email pendaftaran. |
| 4 | `password_resets` | PasswordReset | 6 | `id` | Token sekali pakai reset kata sandi. |
| 5 | `admin_invites` | AdminInvite | 8 | `id` | Undangan/promosi akun menjadi admin. |
| 6 | `addresses` | Address | 12 | `id` | Buku alamat pengiriman milik pengguna. |
| 7 | `produk` | Produk | 6 | `id` | Induk produk: nama, slug, gambar utama. |
| 8 | `produk_varian` | ProdukVarian | 12 | `id` | Varian ukuran: harga, stok, berat, dimensi. |
| 9 | `cart_items` | CartItem | 5 | `id` | Isi keranjang belanja per varian. |
| 10 | `orders` | Order | 27 | `id` | Kepala pesanan: status, nilai, kirim, bayar. |
| 11 | `order_items` | OrderItem | 9 | `id` | Item pesanan (salinan saat transaksi). |
| 12 | `reviews` | Review | 9 | `id` | Ulasan dan rating 1–5 per produk per pengguna. |
| 13 | `hero_banners` | HeroBanner | 10 | `id` | Banner beranda yang dapat diatur Owner. |
| 14 | `promo_codes` | PromoCode | 13 | `id` | Kode promo: nilai, syarat, kuota, periode. |
| 15 | `fp_growth_rules` | FpGrowthRule | 9 | `id` | Aturan asosiasi hasil analisis FP-Growth. |
| 16 | `audit_logs` | AuditLog | 9 | `id` | Jejak aktivitas administratif. |
| 17 | `shipping_areas` | ShippingArea | 7 | `id` | Wilayah tujuan dan zona tarif ongkos kirim. |
| 18 | `shipment_events` | ShipmentEvent | 6 | `id` | Riwayat status pengiriman per pesanan. |

Jumlah relasi kunci asing: 16 constraint pada 16 kolom; keunikan: 9 constraint (7
tunggal, 2 gabungan: `cart_items(user_id, variant_id)` dan `reviews(produk_id, user_id)`); indeks: 34
(25 biasa + 9 unik); referensi logis: 6.

## 2. ERD Global

Seluruh 18 tabel dalam satu diagram — lihat halaman A3 pada `ERD - DapoerDjawa.pdf` (Bab 2). Ringkasan
relasi dalam notasi Mermaid:

```mermaid
erDiagram
    users ||--o{ auth_sessions : user_id
    users |o--o{ otp_codes : user_id
    users ||--o{ password_resets : user_id
    users ||--o{ admin_invites : user_id
    users |o--o{ admin_invites : invited_by
    users ||--o{ addresses : user_id
    produk ||--o{ produk_varian : produk_id
    users ||--o{ cart_items : user_id
    produk_varian ||--o{ cart_items : variant_id
    users |o--o{ orders : user_id
    orders ||--o{ order_items : order_id
    produk_varian |o--o{ order_items : variant_id
    produk ||--o{ reviews : produk_id
    produk_varian |o--o{ reviews : varian_id
    users ||--o{ reviews : user_id
    orders ||--o{ shipment_events : order_id
```

## 3. ERD per Domain

- **3.1 Domain Akun & Keamanan** — `users, auth_sessions, otp_codes, password_resets, admin_invites, addresses`
- **3.2 Domain Katalog, Keranjang & Ulasan** — `produk, produk_varian, cart_items, reviews`
- **3.3 Domain Pesanan, Pembayaran & Pengiriman** — `orders, order_items, shipment_events, shipping_areas, promo_codes`
- **3.4 Domain Konten, Analitik & Audit** — `hero_banners, fp_growth_rules, audit_logs`

Gambar keempat domain ada di PDF (Bab 3).

## 4. Kamus Data

### users — entitas User (13 kolom)

Akun pengguna sistem: pembeli (user), admin, dan owner. Menyimpan identitas, kredensial (hash kata sandi), peran, status verifikasi email, status aktif, dan penanda versi sesi untuk mencabut seluruh sesi login sekaligus.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id_user` | TEXT | PK | — | uuid() | Identitas unik pengguna (UUID). |
| `nama_user` | TEXT |  | — | — | Nama lengkap pengguna; juga dipakai sebagai nama pengulas. |
| `email` | TEXT | U | — | — | Alamat email; unik, dipakai sebagai identitas login. |
| `no_hp` | TEXT |  | ya | — | Nomor HP/WhatsApp pengguna. |
| `alamat` | TEXT |  | ya | — | Alamat ringkas pada profil pengguna. |
| `role` | TEXT |  | — | user | Peran pengguna: user, admin, atau owner (default user). |
| `password_hash` | TEXT |  | ya | — | Hash kata sandi (bcrypt, cost 10); kosong bagi akun yang belum menetapkan kata sandi (mis. akun hasil undangan admin). |
| `email_verified_at` | DATETIME |  | ya | — | Waktu email diverifikasi; kosong bila belum terverifikasi. |
| `avatar_url` | TEXT |  | ya | — | URL gambar foto profil pengguna. |
| `is_active` | BOOLEAN |  | — | true | Status akun aktif; akun nonaktif ditolak saat login (default true). |
| `token_version` | INTEGER |  | — | 0 | Versi token sesi; dinaikkan saat seluruh sesi pengguna dicabut. |
| `created_at` | DATETIME |  | — | sekarang | Waktu akun dibuat. |
| `updated_at` | DATETIME |  | — | otomatis | Waktu data akun terakhir diubah. |

### auth_sessions — entitas AuthSession (8 kolom)

Sesi login per perangkat. Satu baris untuk setiap refresh token yang diterbitkan; menyimpan hash token, agen pengguna, alamat IP, masa berlaku, dan waktu pencabutan sesi.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik sesi (UUID). |
| `user_id` | TEXT | FK → `users.id_user` | — | — | Pengguna pemilik sesi (FK ke users.id_user). |
| `refresh_token_hash` | TEXT | U | — | — | Hash refresh token; unik sehingga satu token hanya sah untuk satu sesi. |
| `user_agent` | TEXT |  | ya | — | Agmen peramban/perangkat saat sesi dibuat. |
| `ip_address` | TEXT |  | ya | — | Alamat IP saat sesi dibuat. |
| `expires_at` | DATETIME |  | — | — | Waktu kedaluwarsa refresh token. |
| `revoked_at` | DATETIME |  | ya | — | Waktu sesi dicabut (logout); kosong bila sesi masih aktif. |
| `created_at` | DATETIME |  | — | sekarang | Waktu sesi dibuat. |

### otp_codes — entitas OtpCode (9 kolom)

Kode OTP 6 digit untuk verifikasi pendaftaran akun. Kode disimpan sebagai hash beserta jumlah percobaan, masa berlaku, dan waktu pemakaian.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik baris OTP (UUID). |
| `user_id` | TEXT | FK → `users.id_user` | ya | — | Pengguna terkait; kosong bila OTP dikirim untuk email yang belum terdaftar. |
| `email` | TEXT |  | — | — | Email tujuan pengiriman kode OTP. |
| `purpose` | TEXT |  | — | — | Tujuan kode OTP; saat ini signup (verifikasi pendaftaran). |
| `code_hash` | TEXT |  | — | — | Hash kode OTP 6 digit (kode asli tidak disimpan). |
| `attempts` | INTEGER |  | — | 0 | Jumlah percobaan verifikasi yang sudah dilakukan (default 0). |
| `expires_at` | DATETIME |  | — | — | Waktu kedaluwarsa kode OTP. |
| `consumed_at` | DATETIME |  | ya | — | Waktu kode OTP dipakai; kosong bila belum dipakai. |
| `created_at` | DATETIME |  | — | sekarang | Waktu kode OTP diterbitkan. |

### password_resets — entitas PasswordReset (6 kolom)

Token sekali pakai untuk reset kata sandi melalui tautan email. Disimpan sebagai hash beserta masa berlaku dan waktu pemakaian.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik permintaan reset (UUID). |
| `user_id` | TEXT | FK → `users.id_user` | — | — | Pengguna pemilik akun (FK ke users.id_user). |
| `token_hash` | TEXT | U | — | — | Hash token reset; unik. |
| `expires_at` | DATETIME |  | — | — | Waktu kedaluwarsa token. |
| `consumed_at` | DATETIME |  | ya | — | Waktu token dipakai; kosong bila belum dipakai. |
| `created_at` | DATETIME |  | — | sekarang | Waktu token diterbitkan. |

### admin_invites — entitas AdminInvite (8 kolom)

Undangan aktivasi akun admin yang diterbitkan Owner untuk seorang pengguna yang dipromosikan menjadi admin, lengkap dengan catatan siapa yang mengundang.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik undangan (UUID). |
| `user_id` | TEXT | FK → `users.id_user` | — | — | Pengguna yang diundang/dipromosikan menjadi admin (FK ke users.id_user). |
| `email` | TEXT |  | — | — | Email penerima undangan. |
| `invited_by` | TEXT | FK → `users.id_user` | ya | — | Owner yang mengirim undangan (FK ke users.id_user); kosong bila tidak dicatat. |
| `token_hash` | TEXT | U | — | — | Hash token undangan; unik. |
| `expires_at` | DATETIME |  | — | — | Waktu kedaluwarsa undangan. |
| `accepted_at` | DATETIME |  | ya | — | Waktu undangan diterima (akun diaktivasi); kosong bila belum. |
| `created_at` | DATETIME |  | — | sekarang | Waktu undangan dibuat. |

### addresses — entitas Address (12 kolom)

Buku alamat pengiriman milik pembeli. Setiap alamat menyimpan penerima, nomor telepon, alamat lengkap, dan ID wilayah tujuan yang dipakai untuk menghitung ongkos kirim.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik alamat (UUID). |
| `user_id` | TEXT | FK → `users.id_user` | — | — | Pemilik alamat (FK ke users.id_user). |
| `label` | TEXT |  | — | Rumah | Label alamat untuk pemilih alamat, mis. Rumah atau Kantor (default "Rumah"). |
| `recipient_name` | TEXT |  | — | — | Nama penerima paket. |
| `phone` | TEXT |  | — | — | Nomor HP penerima. |
| `street` | TEXT |  | — | — | Alamat lengkap (jalan, nomor rumah, RT/RW, patokan). |
| `postal_code` | TEXT |  | — | — | Kode pos tujuan. |
| `destination_id` | TEXT |  | — | — | ID wilayah tujuan pengiriman (merujuk shipping_areas.id / destination id kurir). |
| `destination_label` | TEXT |  | — | — | Nama wilayah tujuan lengkap untuk ditampilkan, mis. "Balikpapan Selatan, Kota Balikpapan, Kalimantan Timur 76114". |
| `is_default` | BOOLEAN |  | — | false | Penanda alamat utama; aplikasi menjaga hanya satu alamat default per pengguna. |
| `created_at` | DATETIME |  | — | sekarang | Waktu alamat dibuat. |
| `updated_at` | DATETIME |  | — | otomatis | Waktu alamat terakhir diubah. |

### produk — entitas Produk (6 kolom)

Induk produk: nama, deskripsi, slug untuk URL halaman, dan gambar utama. Harga, stok, berat, serta gambar per ukuran berada pada tabel varian.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik produk (UUID). |
| `nama_produk` | TEXT |  | — | — | Nama produk yang tampil di katalog. |
| `deskripsi` | TEXT |  | ya | — | Deskripsi produk untuk halaman detail. |
| `slug` | TEXT | U | — | — | Slug unik untuk URL halaman detail produk. |
| `foto_2` | TEXT |  | ya | — | Berkas gambar utama produk. |
| `created_at` | DATETIME |  | — | sekarang | Waktu produk dibuat. |

### produk_varian — entitas ProdukVarian (12 kolom)

Varian produk per ukuran — satuan yang benar-benar dijual. Menyimpan harga, stok, berat, dimensi kemasan (tinggi, diameter), dan gambar varian.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik varian (UUID). |
| `produk_id` | TEXT | FK → `produk.id` | — | — | Produk induk (FK ke produk.id). |
| `ukuran` | TEXT |  | — | — | Nama ukuran varian, mis. 250 gr / 500 gr / 1 kg. |
| `price` | DECIMAL |  | — | — | Harga jual varian (rupiah). |
| `stok` | INTEGER |  | — | 0 | Jumlah stok tersedia (default 0). |
| `berat` | INTEGER |  | — | 500 | Berat kemasan dalam gram; dipakai menghitung ongkos kirim (default 500). |
| `tinggi` | DECIMAL |  | ya | 5 | Tinggi kemasan dalam cm (default 5). |
| `diameter` | DECIMAL |  | ya | 12 | Diameter kemasan dalam cm (default 12). |
| `img` | TEXT |  | ya | — | Gambar utama varian. |
| `foto_2` | TEXT |  | ya | — | Gambar tambahan varian (ke-2). |
| `foto_3` | TEXT |  | ya | — | Gambar tambahan varian (ke-3). |
| `created_at` | DATETIME |  | — | sekarang | Waktu varian dibuat. |

### cart_items — entitas CartItem (5 kolom)

Isi keranjang belanja pengguna. Satu baris per pasangan pengguna–varian (unik); jumlah item disimpan pada kolom qty.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik baris keranjang (UUID). |
| `user_id` | TEXT | FK → `users.id_user` | — | — | Pemilik keranjang (FK ke users.id_user). |
| `variant_id` | TEXT | FK → `produk_varian.id` | — | — | Varian yang dimasukkan ke keranjang (FK ke produk_varian.id). |
| `qty` | INTEGER |  | — | 1 | Jumlah item; dibatasi 1–999 dan tidak melebihi stok (default 1). |
| `created_at` | DATETIME |  | — | sekarang | Waktu item ditambahkan ke keranjang. |

### orders — entitas Order (27 kolom)

Kepala pesanan: nomor invoice, status, nilai transaksi (subtotal, diskon, ongkir, grand total), data pengiriman dan pembayaran, nomor resi, serta salinan data penerima dan alamat saat check-out.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik pesanan (UUID). |
| `invoice_number` | TEXT | U | — | — | Nomor invoice; unik, dipakai pada dokumen dan tampilan pesanan. |
| `user_id` | TEXT | FK → `users.id_user` | ya | — | Pembeli (FK ke users.id_user); menjadi kosong (SET NULL) bila akun dihapus. |
| `status` | TEXT |  | — | draft | Status pesanan: draft, pending, paid, shipped, delivered, cancelled, refunded, returned, cancel_requested (default draft). |
| `subtotal` | DECIMAL |  | — | 0 | Jumlah harga item sebelum diskon dan ongkos kirim (default 0). |
| `discount` | DECIMAL |  | ya | 0 | Nominal diskon dari kode promo (default 0). |
| `shipping_cost` | DECIMAL |  | ya | 0 | Ongkos kirim yang dibebankan (default 0). |
| `grand_total` | DECIMAL |  | — | 0 | Total bayar = subtotal − diskon + ongkos kirim (default 0). |
| `shipping_courier` | TEXT |  | ya | — | Kurir/layanan pengiriman yang dipilih saat finalisasi. |
| `payment_method` | TEXT |  | ya | — | Metode pembayaran, mis. kanal Midtrans atau "Promo (Gratis)" bila total Rp0. |
| `shipping_address` | TEXT |  | ya | — | Alamat pengiriman (salinan saat check-out). |
| `customer_note` | TEXT |  | ya | — | Catatan pembeli saat check-out. |
| `created_at` | DATETIME |  | — | sekarang | Waktu pesanan dibuat. |
| `customer_name` | TEXT |  | ya | — | Nama penerima paket (salinan saat check-out). |
| `customer_phone` | TEXT |  | ya | — | Nomor HP penerima paket (salinan saat check-out). |
| `shipping_city` | TEXT |  | ya | — | Kota tujuan pengiriman. |
| `biteship_order_id` | TEXT |  | ya | — | ID pesanan pada layanan pengiriman; kunci anti-ganda pembuatan pengiriman. |
| `shipment_requested_at` | DATETIME |  | ya | — | Waktu permintaan pembuatan pengiriman dikirim ke layanan pengiriman. |
| `shipping_postal_code` | TEXT |  | ya | — | Kode pos tujuan pengiriman. |
| `tracking_number` | TEXT |  | ya | — | Nomor resi pengiriman. |
| `total_weight` | INTEGER |  | ya | — | Total berat kiriman dalam gram. |
| `total_length` | INTEGER |  | ya | — | Panjang kiriman dalam cm. |
| `total_width` | INTEGER |  | ya | — | Lebar kiriman dalam cm. |
| `total_height` | INTEGER |  | ya | — | Tinggi kiriman dalam cm. |
| `shipping_area_id` | TEXT |  | ya | — | ID wilayah tujuan pengiriman; referensi logis ke shipping_areas.id. |
| `promo_code` | TEXT |  | ya | — | Kode promo yang dipakai (salinan teks); referensi logis ke promo_codes.code. |
| `notes` | TEXT |  | ya | — | Catatan tambahan/administratif atas pesanan. |

### order_items — entitas OrderItem (9 kolom)

Baris item pesanan. Nama produk, ukuran, gambar, dan harga disalin (snapshot) saat pesanan dibuat sehingga riwayat tetap utuh walau varian berubah atau dihapus.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik baris item (UUID). |
| `order_id` | TEXT | FK → `orders.id` | — | — | Pesanan induk (FK ke orders.id). |
| `variant_id` | TEXT | FK → `produk_varian.id` | ya | — | Varian yang dibeli (FK ke produk_varian.id); menjadi kosong (SET NULL) bila varian dihapus. |
| `product_name` | TEXT |  | — | — | Nama produk saat pesanan dibuat (salinan). |
| `ukuran` | TEXT |  | ya | — | Ukuran varian saat pesanan dibuat (salinan). |
| `product_image` | TEXT |  | ya | — | Gambar produk saat pesanan dibuat (salinan). |
| `price` | DECIMAL |  | — | — | Harga satuan saat pesanan dibuat (salinan). |
| `qty` | INTEGER |  | — | 1 | Jumlah yang dipesan (default 1). |
| `created_at` | DATETIME |  | — | sekarang | Waktu baris item dibuat. |

### reviews — entitas Review (9 kolom)

Ulasan dan rating bintang 1–5 untuk sebuah produk, satu ulasan per pengguna per produk, termasuk balasan Admin/Owner.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik ulasan (UUID). |
| `produk_id` | TEXT | FK → `produk.id` | — | — | Produk yang diulas (FK ke produk.id). |
| `varian_id` | TEXT | FK → `produk_varian.id` | ya | — | Varian yang diulas (FK ke produk_varian.id); kosong bila ulasan untuk produk umum. |
| `user_id` | TEXT | FK → `users.id_user` | — | — | Penulis ulasan (FK ke users.id_user). |
| `user_name` | TEXT |  | — | — | Nama penulis ulasan (salinan saat ulasan dibuat). |
| `rating` | INTEGER |  | — | — | Nilai rating 1–5. |
| `comment` | TEXT |  | — | — | Isi ulasan. |
| `reply` | TEXT |  | ya | — | Balasan Admin/Owner atas ulasan; kosong bila belum dibalas. |
| `created_at` | DATETIME |  | — | sekarang | Waktu ulasan dibuat. |

### hero_banners — entitas HeroBanner (10 kolom)

Banner halaman beranda yang dikelola Owner: gambar, judul, subjudul, tautan, teks tombol, kode promo, status tayang, dan urutan.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik banner (UUID). |
| `image_url` | TEXT |  | — | — | URL/berkas gambar banner. |
| `title` | TEXT |  | — | — | Judul utama banner. |
| `subtitle` | TEXT |  | ya | — | Subjudul banner (opsional). |
| `link_url` | TEXT |  | ya | — | Tautan tujuan saat banner diklik. |
| `promo_code` | TEXT |  | ya | — | Kode promo yang ditampilkan pada banner; referensi logis ke promo_codes.code. |
| `cta_text` | TEXT |  | ya | Belanja Sekarang | Teks tombol aksi (default "Belanja Sekarang"). |
| `is_active` | BOOLEAN |  | — | true | Penanda banner ditayangkan di beranda (default true). |
| `sort_order` | INTEGER |  | — | 0 | Urutan tampil banner; makin kecil makin awal (default 0). |
| `created_at` | DATETIME |  | — | sekarang | Waktu banner dibuat. |

### promo_codes — entitas PromoCode (13 kolom)

Kode promo: jenis dan nilai diskon, batas maksimal, minimal belanja, masa berlaku, kuota pemakaian, dan penghitung pemakaian.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik kode promo (UUID). |
| `code` | TEXT | U | — | — | Kode promo; unik, huruf kapital. |
| `discount_type` | TEXT |  | — | — | Jenis diskon: nominal (rupiah) atau percentage (persen). |
| `discount_value` | DECIMAL |  | — | — | Nilai diskon: rupiah bila nominal, persen bila percentage. |
| `max_discount` | DECIMAL |  | ya | — | Batas maksimal diskon untuk tipe percentage. |
| `min_order_value` | DECIMAL |  | ya | 0 | Minimal belanja agar kode dapat dipakai (default 0). |
| `start_date` | DATETIME |  | ya | sekarang | Awal masa berlaku kode (default waktu dibuat). |
| `end_date` | DATETIME |  | ya | — | Akhir masa berlaku kode; kosong bila tanpa batas waktu. |
| `usage_limit` | INTEGER |  | ya | — | Kuota total pemakaian kode; kosong bila tanpa batas. |
| `used_count` | INTEGER |  | — | 0 | Jumlah pemakaian yang sudah tercatat (default 0). |
| `is_active` | BOOLEAN |  | — | true | Penanda kode promo aktif (default true). |
| `created_at` | DATETIME |  | — | sekarang | Waktu kode promo dibuat. |
| `updated_at` | DATETIME |  | — | otomatis | Waktu kode promo terakhir diubah. |

### fp_growth_rules — entitas FpGrowthRule (9 kolom)

Aturan asosiasi hasil analisis FP-Growth atas pesanan berstatus delivered: produk anteseden–konsekuen beserta nilai support, confidence, dan lift per batch perhitungan.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik aturan (UUID). |
| `product_a` | TEXT |  | — | — | Produk anteseden; dapat memuat beberapa nama produk dipisah koma. |
| `product_b` | TEXT |  | — | — | Produk konsekuen. |
| `product_c` | TEXT |  | ya | — | Produk anteseden ke-2 untuk aturan 3-itemset (`{A, B} → C`); kosong untuk aturan 2-itemset. |
| `support` | DECIMAL |  | — | — | Nilai support aturan (proporsi transaksi yang memuat kombinasi). |
| `confidence` | DECIMAL |  | — | — | Nilai confidence aturan (peluang konsekuen muncul bila anteseden muncul). |
| `lift` | FLOAT |  | — | — | Nilai lift; > 1 berarti asosiasi lebih kuat daripada kebetulan. |
| `batch_id` | TEXT |  | ya | — | Penanda batch perhitungan, format batch-<milidetik>; aturan lama diganti tiap perhitungan. |
| `created_at` | DATETIME |  | — | sekarang | Waktu aturan dihasilkan. |

### audit_logs — entitas AuditLog (9 kolom)

Jejak aktivitas administratif (Admin/Owner): pelaku, jenis aksi, entitas sasaran, dan rincian perubahan dalam bentuk JSON.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik catatan audit (UUID). |
| `user_id` | TEXT |  | — | — | Pelaku aksi; referensi logis ke users.id_user (tanpa FK). |
| `user_email` | TEXT |  | — | — | Email pelaku saat aksi dicatat (salinan). |
| `user_role` | TEXT |  | — | — | Peran pelaku saat aksi dicatat (salinan). |
| `action` | TEXT |  | — | — | Jenis aksi, mis. create_product, update_product, update_order_status, create_admin. |
| `entity_type` | TEXT |  | — | — | Jenis entitas sasaran, mis. produk, orders, admin, promo. |
| `entity_id` | TEXT |  | ya | — | ID entitas sasaran. |
| `details` | JSONB |  | ya | — | Rincian perubahan dalam bentuk JSON (mis. nilai lama dan nilai baru). |
| `created_at` | DATETIME |  | — | sekarang | Waktu aksi dicatat. |

### shipping_areas — entitas ShippingArea (7 kolom)

Data referensi wilayah tujuan pengiriman: kecamatan, kota, provinsi, kode pos, zona tarif ongkir, dan label tampilan.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | — | ID wilayah tujuan pengiriman (dipakai sebagai destination id pada alamat dan pesanan). |
| `name` | TEXT |  | — | — | Nama kecamatan/wilayah tujuan. |
| `city` | TEXT |  | — | — | Kota/kabupaten. |
| `province` | TEXT |  | — | — | Provinsi. |
| `postal_code` | TEXT |  | — | — | Kode pos wilayah. |
| `zone` | TEXT |  | — | — | Zona tarif ongkir: balikpapan_local, kalimantan, jawa, sumatera, bali_nusa, sulawesi, maluku_papua. |
| `label` | TEXT |  | — | — | Label wilayah lengkap untuk tampilan, mis. "Balikpapan Selatan, Kota Balikpapan, Kalimantan Timur 76114". |

### shipment_events — entitas ShipmentEvent (6 kolom)

Riwayat status pengiriman sebuah pesanan yang dicatat dari layanan pelacakan: status, catatan, dan waktu pembaruan.

| Kolom | Tipe | Kunci | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | TEXT | PK | — | uuid() | Identitas unik kejadian pengiriman (UUID). |
| `order_id` | TEXT | FK → `orders.id` | — | — | Pesanan terkait (FK ke orders.id). |
| `tracking_number` | TEXT |  | — | — | Nomor resi yang dilacak. |
| `status` | TEXT |  | — | — | Status pengiriman dari layanan pelacakan. |
| `note` | TEXT |  | — | — | Catatan/keterangan status pengiriman. |
| `updated_at` | DATETIME |  | — | sekarang | Waktu status pengiriman dicatat. |


## 5. Daftar Relasi

### 5.1 Relasi Kunci Asing

| No | Anak (tabel.kolom) | Induk (tabel.kolom) | Kardinalitas | ON DELETE |
|---:|---|---|---|---|
| 1 | `auth_sessions.user_id` | `users.id_user` | N : 1 | Cascade |
| 2 | `otp_codes.user_id` | `users.id_user` | 0..N : 1 | Cascade |
| 3 | `password_resets.user_id` | `users.id_user` | N : 1 | Cascade |
| 4 | `admin_invites.user_id` | `users.id_user` | N : 1 | Cascade |
| 5 | `admin_invites.invited_by` | `users.id_user` | 0..N : 1 | SetNull |
| 6 | `addresses.user_id` | `users.id_user` | N : 1 | Cascade |
| 7 | `produk_varian.produk_id` | `produk.id` | N : 1 | Cascade |
| 8 | `cart_items.user_id` | `users.id_user` | N : 1 | Cascade |
| 9 | `cart_items.variant_id` | `produk_varian.id` | N : 1 | Cascade |
| 10 | `orders.user_id` | `users.id_user` | 0..N : 1 | SetNull |
| 11 | `order_items.order_id` | `orders.id` | N : 1 | Cascade |
| 12 | `order_items.variant_id` | `produk_varian.id` | 0..N : 1 | SetNull |
| 13 | `reviews.produk_id` | `produk.id` | N : 1 | Cascade |
| 14 | `reviews.varian_id` | `produk_varian.id` | 0..N : 1 | SetNull |
| 15 | `reviews.user_id` | `users.id_user` | N : 1 | Cascade |
| 16 | `shipment_events.order_id` | `orders.id` | N : 1 | Cascade |

Kardinalitas dibaca dari sisi anak ke induk; `0..N` berarti kolom kunci asing boleh kosong (NULL).

### 5.2 Referensi Logis Tanpa Kunci Asing

| No | Tabel.kolom | Merujuk ke | Perilaku bila data induk berubah | Catatan |
|---:|---|---|---|---|
| 1 | `orders.promo_code` | `promo_codes.code` | Teks disimpan apa adanya; kode promo boleh diubah/dihapus tanpa mengubah riwayat pesanan. | Kuota dikembalikan lewat pembaruan promo_codes.used_count berdasarkan teks kode. |
| 2 | `orders.shipping_area_id` | `shipping_areas.id` | Tidak ada pembatasan; wilayah cukup dikirim sebagai ID tujuan ke layanan pengiriman. | Pada mode mock, ID wilayah yang tidak ditemukan ditolak `400 BadRequest`; jika atribut `zone` kosong, fallback ke zona `jawa`. |
| 3 | `addresses.destination_id` | `shipping_areas.id` | Alamat tetap sah walau data wilayah berubah; label wilayah disalin di destination_label. | Dipakai sebagai ID tujuan saat menghitung ongkir dan membuat pengiriman. |
| 4 | `hero_banners.promo_code` | `promo_codes.code` | Banner tetap tayang walau kode promo sudah tidak aktif; validasi terjadi saat kode dipakai. | Hanya menampilkan kode pada banner beranda. |
| 5 | `fp_growth_rules.product_a, product_b, product_c` | `produk.nama_produk` | Aturan disimpan sebagai NAMA produk, bukan ID; aturan dihitung ulang penuh tiap analisis. | Bila nama produk berubah, aturan lama tidak lagi cocok sampai FP-Growth dijalankan ulang. |
| 6 | `audit_logs.user_id` | `users.id_user` | Catatan audit tidak boleh ikut terhapus saat akun dihapus; email dan peran pelaku disalin ke log. | Log tetap terbaca walau pengguna sudah tidak ada. |

## 6. Aturan Integritas dan Catatan Desain

### 6.1 Aturan Penghapusan (ON DELETE)

- **CASCADE** (12 kunci asing): `auth_sessions.user_id`, `otp_codes.user_id`, `password_resets.user_id`, `admin_invites.user_id`, `addresses.user_id`, `produk_varian.produk_id`, `cart_items.user_id`, `cart_items.variant_id`, `order_items.order_id`, `reviews.produk_id`, `reviews.user_id`, `shipment_events.order_id`.
- **SET NULL** (4 kunci asing): `admin_invites.invited_by`, `orders.user_id`, `order_items.variant_id`, `reviews.varian_id`.

### 6.2 Keunikan Data

| Tabel | Kolom | Jenis |
|---|---|---|
| `users` | `email` | tunggal |
| `auth_sessions` | `refresh_token_hash` | tunggal |
| `password_resets` | `token_hash` | tunggal |
| `admin_invites` | `token_hash` | tunggal |
| `produk` | `slug` | tunggal |
| `cart_items` | `user_id, variant_id` | gabungan |
| `orders` | `invoice_number` | tunggal |
| `reviews` | `produk_id, user_id` | gabungan |
| `promo_codes` | `code` | tunggal |

### 6.3 Indeks

- **Indeks Unik (9):** `users(email)`, `auth_sessions(refresh_token_hash)`, `password_resets(token_hash)`, `admin_invites(token_hash)`, `produk(slug)`, `cart_items(user_id, variant_id)`, `orders(invoice_number)`, `reviews(produk_id, user_id)`, `promo_codes(code)`.
- **Indeks Non-Unik (25):**
  - `users`: `(role)`
  - `auth_sessions`: `(user_id, revoked_at)`
  - `otp_codes`: `(email, purpose, consumed_at)`
  - `password_resets`: `(user_id, consumed_at)`
  - `admin_invites`: `(email, accepted_at)`
  - `addresses`: `(user_id, is_default)`
  - `produk`: `(nama_produk)`
  - `produk_varian`: `(produk_id)`
  - `cart_items`: `(user_id)`
  - `orders`: `(user_id, created_at DESC)`, `(status, created_at DESC)`, `(tracking_number)`, `(biteship_order_id)`
  - `order_items`: `(order_id)`
  - `reviews`: `(produk_id, created_at DESC)`
  - `hero_banners`: `(is_active, sort_order)`
  - `fp_growth_rules`: `(product_a)`, `(batch_id)`
  - `audit_logs`: `(entity_type, created_at DESC)`, `(created_at DESC)`
  - `shipping_areas`: `(name)`, `(city)`, `(postal_code)`
  - `shipment_events`: `(order_id, updated_at DESC)`, `(tracking_number)`

### 6.4 Salinan Data (Snapshot) dan Denormalisasi

- `order_items.product_name, ukuran, product_image, price` — salinan varian saat pesanan dibuat.
- `orders.shipping_address, customer_name, customer_phone, shipping_city, shipping_postal_code` — salinan saat check-out.
- `reviews.user_name` — nama penulis saat ulasan dibuat.
- `audit_logs.user_email, user_role` — identitas pelaku saat aksi dicatat.
- `orders.promo_code`, `orders.shipping_area_id` — nilai teks saat transaksi, bukan kunci asing.
- `orders.total_weight, total_length, total_width, total_height` — dimensi kiriman ke layanan pengiriman.

### 6.5 Referensi Logis dan Kunci Asing

Kunci asing untuk data turunan yang harus ikut berubah/terhapus; referensi logis untuk riwayat dan data referensi
(promo, wilayah, nama produk, pelaku audit) yang tidak boleh berubah mengikuti induknya. Keabsahannya dijaga aplikasi.

### 6.6 Catatan Penyimpanan

- Kunci utama teks UUID buatan aplikasi (bukan auto-increment).
- DATETIME disimpan sebagai bilangan bulat epoch milidetik.
- DECIMAL disimpan dengan afinitas NUMERIK oleh SQLite; pembulatan dilakukan aplikasi.
- BOOLEAN disimpan 0/1; JSONB (`audit_logs.details`) menyimpan objek JSON bebas.
- `shipping_areas` adalah data referensi statis (63 wilayah contoh) tanpa kunci asing.

### 6.7 Catatan Kualitas Model

- Penamaan gambar produk tidak seragam: `produk` hanya punya `foto_2`, sedangkan `produk_varian` punya `img`,
  `foto_2`, `foto_3`.
- `orders` berisi 27 kolom datar (alamat, penerima, dimensi, pengiriman bercampur).
- Data wilayah dan audit tanpa kunci asing: `orders.shipping_area_id`, `addresses.destination_id`,
  `audit_logs.user_id` hanya dijaga aplikasi.
- Aturan FP-Growth memakai nama produk; ganti nama produk membuat aturan lama tidak cocok sampai analisis ulang.

---

DapoerDjawa · Kota Balikpapan, Kalimantan Timur · Dokumen Internal & Referensi Teknis
