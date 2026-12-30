# Design Table (SQLite) — DapoerDjawa

VERSI      1.1
TANGGAL    30 Desember 2026
PROYEK     DapoerDjawa Local — Database SQLite (`backend/prisma/dev.db`) + Prisma ORM 6
SUMBER     `documents/ERD/ERD - DapoerDjawa.md`, `backend/prisma/schema.prisma`, dan migrasi SQLite (`20261215063702_init_sqlite` + `20261229155905_fix_security_and_payment_bugs`)

Dokumen ini berisi **rancangan fisik tabel (*physical table design*)** basis data **SQLite** untuk sistem **DapoerDjawa** yang diturunkan langsung dari ERD. Total rancangan terdiri dari **18 tabel**, **181 kolom** (178 kolom dari ERD dasar + 3 kolom penguatan keamanan OTP & pembayaran Midtrans), **16 Foreign Key**, **9 Unique Constraint**, **34 Indeks** (9 unik + 25 non-unik), dan **6 Referensi Logis**.

---

## 1. Ringkasan Daftar 18 Tabel

| No | Nama Tabel | Model Prisma | Domain | Kolom | Primary Key | Keterangan Singkat |
|---:|---|---|---|---:|---|---|
| 1 | `users` | `User` | Akun & Keamanan | 13 | `id_user` | Akun pembeli (`user`), `admin`, dan `owner` |
| 2 | `auth_sessions` | `AuthSession` | Akun & Keamanan | 8 | `id` | Sesi login & refresh token per perangkat |
| 3 | `otp_codes` | `OtpCode` | Akun & Keamanan | 11 | `id` | OTP 6 digit verifikasi pendaftaran (+ pending credential) |
| 4 | `password_resets` | `PasswordReset` | Akun & Keamanan | 6 | `id` | Token sekali pakai reset password |
| 5 | `admin_invites` | `AdminInvite` | Akun & Keamanan | 8 | `id` | Undangan aktivasi/promosi akun admin |
| 6 | `addresses` | `Address` | Akun & Keamanan | 12 | `id` | Buku alamat pengiriman pengguna |
| 7 | `produk` | `Produk` | Katalog & Ulasan | 6 | `id` | Induk produk kue kering |
| 8 | `produk_varian` | `ProdukVarian` | Katalog & Ulasan | 12 | `id` | Varian ukuran, harga, stok, berat, dimensi & foto |
| 9 | `cart_items` | `CartItem` | Katalog & Ulasan | 5 | `id` | Item keranjang belanja per pengguna–varian |
| 10 | `reviews` | `Review` | Katalog & Ulasan | 9 | `id` | Ulasan, rating 1–5 & balasan admin |
| 11 | `orders` | `Order` | Pesanan & Pengiriman | 28 | `id` | Kepala pesanan, total, Midtrans, Biteship & snapshot alamat |
| 12 | `order_items` | `OrderItem` | Pesanan & Pengiriman | 9 | `id` | Detail snapshot item yang dibeli per pesanan |
| 13 | `shipment_events` | `ShipmentEvent` | Pesanan & Pengiriman | 6 | `id` | Riwayat status pelacakan pengiriman |
| 14 | `shipping_areas` | `ShippingArea` | Pesanan & Pengiriman | 7 | `id` | Referensi kecamatan, kode pos & zona ongkir |
| 15 | `promo_codes` | `PromoCode` | Pesanan & Pengiriman | 13 | `id` | Kode promo diskon, kuota & masa berlaku |
| 16 | `hero_banners` | `HeroBanner` | Konten, Analitik & Audit | 10 | `id` | Banner slider beranda yang dikelola Owner |
| 17 | `fp_growth_rules` | `FpGrowthRule` | Konten, Analitik & Audit | 9 | `id` | Aturan asosiasi rekomendasi bundling FP-Growth |
| 18 | `audit_logs` | `AuditLog` | Konten, Analitik & Audit | 9 | `id` | Jejak aktivitas administratif Admin/Owner |

### Diagram Relasi Antartabel (Mermaid)

```mermaid
erDiagram
    users ||--o{ auth_sessions : "user_id (CASCADE)"
    users |o--o{ otp_codes : "user_id (CASCADE)"
    users ||--o{ password_resets : "user_id (CASCADE)"
    users ||--o{ admin_invites : "user_id (CASCADE)"
    users |o--o{ admin_invites : "invited_by (SET NULL)"
    users ||--o{ addresses : "user_id (CASCADE)"
    produk ||--o{ produk_varian : "produk_id (CASCADE)"
    users ||--o{ cart_items : "user_id (CASCADE)"
    produk_varian ||--o{ cart_items : "variant_id (CASCADE)"
    users |o--o{ orders : "user_id (SET NULL)"
    orders ||--o{ order_items : "order_id (CASCADE)"
    produk_varian |o--o{ order_items : "variant_id (SET NULL)"
    produk ||--o{ reviews : "produk_id (CASCADE)"
    produk_varian |o--o{ reviews : "varian_id (SET NULL)"
    users ||--o{ reviews : "user_id (CASCADE)"
    orders ||--o{ shipment_events : "order_id (CASCADE)"
```

---

## 2. Konvensi Tipe Data SQLite

| Tipe di Prisma | Tipe DDL SQLite | Penyimpanan Aktual SQLite | Catatan |
|---|---|---|---|
| `String` | `TEXT` | UTF-8 string | UUID v4 dihasilkan aplikasi (`@default(uuid())`) |
| `Int` | `INTEGER` | Signed integer | Dipakai untuk stok, qty, rating, berat (gram), dimensi (cm) |
| `Float` | `REAL` | IEEE 754 float 64-bit | Dipakai pada `fp_growth_rules.lift` |
| `Decimal` | `DECIMAL` | Numeric affinity | Harga rupiah, subtotal, diskon, ongkir, support/confidence |
| `Boolean` | `BOOLEAN` | Integer `0` / `1` | `is_active`, `is_default` |
| `DateTime` | `DATETIME` | Epoch milidetik / ISO timestamp | Default `CURRENT_TIMESTAMP` |
| `Json` | `JSONB` | JSON tervalidasi | Dipakai pada `audit_logs.details` |

---

## 3. Desain Detail per Tabel

### A. Domain Akun & Keamanan

#### 1. Tabel `users` (`User` — 13 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id_user` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik pengguna |
| `nama_user` | `TEXT` | — | `NOT NULL` | — | Nama lengkap pengguna (maks. 100 karakter) |
| `email` | `TEXT` | `UNIQUE` | `NOT NULL` | — | Email login (dinormalisasi lowercase, domain `@gmail.com`) |
| `no_hp` | `TEXT` | — | `NULL` | — | Nomor HP / WhatsApp |
| `alamat` | `TEXT` | — | `NULL` | — | Alamat ringkas pada profil |
| `role` | `TEXT` | `INDEX` | `NOT NULL` | `'user'` | Nilai sah: `'user'`, `'admin'`, `'owner'` |
| `password_hash` | `TEXT` | — | `NULL` | — | Hash bcrypt (cost 10); `NULL` untuk admin undangan baru |
| `email_verified_at` | `DATETIME` | — | `NULL` | — | Waktu verifikasi OTP / penerimaan undangan |
| `avatar_url` | `TEXT` | — | `NULL` | — | URL foto profil |
| `is_active` | `BOOLEAN` | — | `NOT NULL` | `true` | Status aktif akun |
| `token_version` | `INTEGER` | — | `NOT NULL` | `0` | Dinaikkan saat ganti password / ubah role untuk mencabut JWT lama |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu pendaftaran |
| `updated_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu pembaruan terakhir |

- **Indeks**: `users_email_key` (`UNIQUE (email)`), `users_role_idx` (`(role)`).

---

#### 2. Tabel `auth_sessions` (`AuthSession` — 8 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik sesi |
| `user_id` | `TEXT` | `FK → users(id_user)` | `NOT NULL` | — | Pemilik sesi (`ON DELETE CASCADE`) |
| `refresh_token_hash` | `TEXT` | `UNIQUE` | `NOT NULL` | — | Hash SHA-256 refresh token (rotasi sekali pakai) |
| `user_agent` | `TEXT` | — | `NULL` | — | Info browser/perangkat (maks. 512 karakter) |
| `ip_address` | `TEXT` | — | `NULL` | — | IP klien saat login/refresh |
| `expires_at` | `DATETIME` | — | `NOT NULL` | — | Masa berlaku sesi (7 hari) |
| `revoked_at` | `DATETIME` | — | `NULL` | — | Terisi saat logout / rotasi / cabut sesi |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu sesi diterbitkan |

- **Indeks**: `auth_sessions_refresh_token_hash_key` (`UNIQUE (refresh_token_hash)`), `auth_sessions_user_id_revoked_at_idx` (`(user_id, revoked_at)`).

---

#### 3. Tabel `otp_codes` (`OtpCode` — 11 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik OTP |
| `user_id` | `TEXT` | `FK → users(id_user)` | `NULL` | — | Pengguna terkait (`ON DELETE CASCADE`) |
| `email` | `TEXT` | — | `NOT NULL` | — | Email tujuan pengiriman OTP |
| `purpose` | `TEXT` | — | `NOT NULL` | — | Tujuan OTP (saat ini `'signup'`) |
| `code_hash` | `TEXT` | — | `NOT NULL` | — | Hash HMAC/SHA-256 kode OTP 6 digit |
| `pending_password_hash` | `TEXT` | — | `NULL` | — | *(Tambahan migrasi `20261229155905`)* Hash password pendaftar yang baru diterapkan saat OTP terverifikasi (cegah *pre-account takeover*) |
| `pending_nama_user` | `TEXT` | — | `NULL` | — | *(Tambahan migrasi `20261229155905`)* Nama pendaftar yang baru diterapkan saat OTP terverifikasi |
| `attempts` | `INTEGER` | — | `NOT NULL` | `0` | Jumlah percobaan salah (maks. 5) |
| `expires_at` | `DATETIME` | — | `NOT NULL` | — | Kedaluwarsa OTP (10 menit) |
| `consumed_at` | `DATETIME` | — | `NULL` | — | Waktu OTP dipakai / dibatalkan |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu OTP diterbitkan |

- **Indeks**: `otp_codes_email_purpose_consumed_at_idx` (`(email, purpose, consumed_at)`).

---

#### 4. Tabel `password_resets` (`PasswordReset` — 6 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik permintaan reset |
| `user_id` | `TEXT` | `FK → users(id_user)` | `NOT NULL` | — | Pemilik akun (`ON DELETE CASCADE`) |
| `token_hash` | `TEXT` | `UNIQUE` | `NOT NULL` | — | Hash SHA-256 token reset sekali pakai |
| `expires_at` | `DATETIME` | — | `NOT NULL` | — | Kedaluwarsa token (30 menit) |
| `consumed_at` | `DATETIME` | — | `NULL` | — | Waktu token dipakai |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu token dibuat |

- **Indeks**: `password_resets_token_hash_key` (`UNIQUE (token_hash)`), `password_resets_user_id_consumed_at_idx` (`(user_id, consumed_at)`).

---

#### 5. Tabel `admin_invites` (`AdminInvite` — 8 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik undangan |
| `user_id` | `TEXT` | `FK → users(id_user)` | `NOT NULL` | — | Akun yang diundang/dipromosikan (`ON DELETE CASCADE`) |
| `email` | `TEXT` | — | `NOT NULL` | — | Email penerima undangan |
| `invited_by` | `TEXT` | `FK → users(id_user)` | `NULL` | — | Owner pengundang (`ON DELETE SET NULL`) |
| `token_hash` | `TEXT` | `UNIQUE` | `NOT NULL` | — | Hash SHA-256 token undangan |
| `expires_at` | `DATETIME` | — | `NOT NULL` | — | Masa berlaku undangan (48 jam) |
| `accepted_at` | `DATETIME` | — | `NULL` | — | Waktu aktivasi akun admin |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu undangan dibuat |

- **Indeks**: `admin_invites_token_hash_key` (`UNIQUE (token_hash)`), `admin_invites_email_accepted_at_idx` (`(email, accepted_at)`).

---

#### 6. Tabel `addresses` (`Address` — 12 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik alamat |
| `user_id` | `TEXT` | `FK → users(id_user)` | `NOT NULL` | — | Pemilik alamat (`ON DELETE CASCADE`) |
| `label` | `TEXT` | — | `NOT NULL` | `'Rumah'` | Label alamat (Rumah, Kantor, dll.) |
| `recipient_name` | `TEXT` | — | `NOT NULL` | — | Nama penerima paket |
| `phone` | `TEXT` | — | `NOT NULL` | — | Nomor telepon penerima |
| `street` | `TEXT` | — | `NOT NULL` | — | Detail alamat jalan/blok/RT/RW |
| `postal_code` | `TEXT` | — | `NOT NULL` | — | Kode pos 5 digit |
| `destination_id` | `TEXT` | Ref. logis → `shipping_areas(id)` | `NOT NULL` | — | ID wilayah tujuan Biteship/mock (mis. `IDNP15IDNC19IDND1519IDZ76114`) |
| `destination_label` | `TEXT` | — | `NOT NULL` | — | Label kecamatan, kota, provinsi & kode pos |
| `is_default` | `BOOLEAN` | — | `NOT NULL` | `false` | Penanda alamat utama (hanya 1 per user) |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu alamat dibuat |
| `updated_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu alamat diubah |

- **Indeks**: `addresses_user_id_is_default_idx` (`(user_id, is_default)`).

---

### B. Domain Katalog, Keranjang & Ulasan

#### 7. Tabel `produk` (`Produk` — 6 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik produk |
| `nama_produk` | `TEXT` | `INDEX` | `NOT NULL` | — | Nama produk (juga dipakai sebagai kunci pencocokan FP-Growth) |
| `deskripsi` | `TEXT` | — | `NULL` | — | Deskripsi lengkap produk |
| `slug` | `TEXT` | `UNIQUE` | `NOT NULL` | — | Slug URL ramah SEO (mis. `nastar-classic`) |
| `foto_2` | `TEXT` | — | `NULL` | — | Gambar utama/cadangan induk produk |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu produk ditambahkan |

- **Indeks**: `produk_slug_key` (`UNIQUE (slug)`), `produk_nama_produk_idx` (`(nama_produk)`).

---

#### 8. Tabel `produk_varian` (`ProdukVarian` — 12 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik varian |
| `produk_id` | `TEXT` | `FK → produk(id)` | `NOT NULL` | — | Produk induk (`ON DELETE CASCADE`) |
| `ukuran` | `TEXT` | — | `NOT NULL` | — | Ukuran toples (mis. `'300gr'`, `'500gr'`) |
| `price` | `DECIMAL` | — | `NOT NULL` | — | Harga jual dalam rupiah |
| `stok` | `INTEGER` | — | `NOT NULL` | `0` | Jumlah stok tersedia (dijaga `>= 0`) |
| `berat` | `INTEGER` | — | `NOT NULL` | `500` | Berat kotor per toples dalam gram (untuk hitung ongkir) |
| `tinggi` | `DECIMAL` | — | `NULL` | `5` | Tinggi toples dalam cm |
| `diameter` | `DECIMAL` | — | `NULL` | `12` | Diameter toples dalam cm |
| `img` | `TEXT` | — | `NULL` | — | Path foto utama varian (`/uploads/foto-produk/...`) |
| `foto_2` | `TEXT` | — | `NULL` | — | Path foto detail varian |
| `foto_3` | `TEXT` | — | `NULL` | — | Path foto makro varian |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu varian dibuat |

- **Indeks**: `produk_varian_produk_id_idx` (`(produk_id)`).

---

#### 9. Tabel `cart_items` (`CartItem` — 5 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik baris keranjang |
| `user_id` | `TEXT` | `FK → users(id_user)`, `UNIQUE(user_id, variant_id)` | `NOT NULL` | — | Pemilik keranjang (`ON DELETE CASCADE`) |
| `variant_id` | `TEXT` | `FK → produk_varian(id)`, `UNIQUE(user_id, variant_id)` | `NOT NULL` | — | Varian yang dimasukkan (`ON DELETE CASCADE`) |
| `qty` | `INTEGER` | — | `NOT NULL` | `1` | Jumlah toples (1–999, tidak melebihi stok) |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu ditambahkan |

- **Indeks**: `cart_items_user_id_idx` (`(user_id)`), `cart_items_user_id_variant_id_key` (`UNIQUE (user_id, variant_id)`).

---

#### 10. Tabel `reviews` (`Review` — 9 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik ulasan |
| `produk_id` | `TEXT` | `FK → produk(id)`, `UNIQUE(produk_id, user_id)` | `NOT NULL` | — | Produk yang diulas (`ON DELETE CASCADE`) |
| `varian_id` | `TEXT` | `FK → produk_varian(id)` | `NULL` | — | Varian yang dibeli (`ON DELETE SET NULL`) |
| `user_id` | `TEXT` | `FK → users(id_user)`, `UNIQUE(produk_id, user_id)` | `NOT NULL` | — | Pembeli pengulas (`ON DELETE CASCADE`) |
| `user_name` | `TEXT` | — | `NOT NULL` | — | Snapshot nama pengulas |
| `rating` | `INTEGER` | — | `NOT NULL` | — | Nilai rating 1–5 |
| `comment` | `TEXT` | — | `NOT NULL` | — | Isi komentar ulasan |
| `reply` | `TEXT` | — | `NULL` | — | Balasan Admin/Owner |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu ulasan dibuat |

- **Indeks**: `reviews_produk_id_created_at_idx` (`(produk_id, created_at DESC)`), `reviews_produk_id_user_id_key` (`UNIQUE (produk_id, user_id)`).

---

### C. Domain Pesanan, Pembayaran & Pengiriman

#### 11. Tabel `orders` (`Order` — 28 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik pesanan |
| `invoice_number` | `TEXT` | `UNIQUE` | `NOT NULL` | — | Nomor invoice unik (mis. `INV-YYYYMMDD-XXXX`) |
| `user_id` | `TEXT` | `FK → users(id_user)` | `NULL` | — | Pembeli (`ON DELETE SET NULL` agar riwayat tetap utuh) |
| `status` | `TEXT` | `INDEX` | `NOT NULL` | `'draft'` | `draft`, `pending`, `paid`, `shipped`, `delivered`, `cancel_requested`, `cancelled`, `refunded`, `returned` |
| `subtotal` | `DECIMAL` | — | `NOT NULL` | `0` | Total harga item sebelum diskon & ongkir |
| `discount` | `DECIMAL` | — | `NULL` | `0` | Potongan promo |
| `shipping_cost` | `DECIMAL` | — | `NULL` | `0` | Ongkos kirim terverifikasi dari Biteship/mock |
| `grand_total` | `DECIMAL` | — | `NOT NULL` | `0` | Total bayar (`max(0, subtotal - discount + shipping_cost)`) |
| `shipping_courier` | `TEXT` | — | `NULL` | — | Nama kurir & layanan (mis. `JNE - Reguler`) |
| `payment_method` | `TEXT` | — | `NULL` | — | Kanal pembayaran Midtrans atau `'Promo (Gratis)'` |
| `shipping_address` | `TEXT` | — | `NULL` | — | Snapshot alamat pengiriman saat finalisasi |
| `customer_note` | `TEXT` | — | `NULL` | — | Catatan pembeli (maks. 500 karakter) |
| `created_at` | `DATETIME` | `INDEX` | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu pesanan dibuat |
| `customer_name` | `TEXT` | — | `NULL` | — | Snapshot nama penerima |
| `customer_phone` | `TEXT` | — | `NULL` | — | Snapshot nomor HP penerima |
| `shipping_city` | `TEXT` | — | `NULL` | — | Label kota/kecamatan tujuan |
| `midtrans_order_id` | `TEXT` | — | `NULL` | — | *(Tambahan migrasi `20261229155905`)* ID transaksi aktif di Midtrans (termasuk suffix retry) |
| `biteship_order_id` | `TEXT` | `INDEX` | `NULL` | — | ID order pengiriman di Biteship (kunci anti-duplikasi pickup) |
| `shipment_requested_at` | `DATETIME` | — | `NULL` | — | Timestamp klaim 2-fase saat memesan kurir |
| `shipping_postal_code` | `TEXT` | — | `NULL` | — | Kode pos tujuan |
| `tracking_number` | `TEXT` | `INDEX` | `NULL` | — | Nomor resi pengiriman |
| `total_weight` | `INTEGER` | — | `NULL` | — | Berat total paket + kemasan (gram) |
| `total_length` | `INTEGER` | — | `NULL` | — | Panjang paket (cm) |
| `total_width` | `INTEGER` | — | `NULL` | — | Lebar paket (cm) |
| `total_height` | `INTEGER` | — | `NULL` | — | Tinggi paket (cm) |
| `shipping_area_id` | `TEXT` | Ref. logis → `shipping_areas(id)` | `NULL` | — | ID area tujuan pengiriman |
| `promo_code` | `TEXT` | Ref. logis → `promo_codes(code)` | `NULL` | — | Kode promo yang dipakai saat checkout |
| `notes` | `TEXT` | — | `NULL` | — | Catatan internal/administratif |

- **Indeks**: `orders_invoice_number_key` (`UNIQUE (invoice_number)`), `orders_user_id_created_at_idx` (`(user_id, created_at DESC)`), `orders_status_created_at_idx` (`(status, created_at DESC)`), `orders_tracking_number_idx` (`(tracking_number)`), `orders_biteship_order_id_idx` (`(biteship_order_id)`).

---

#### 12. Tabel `order_items` (`OrderItem` — 9 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik baris item |
| `order_id` | `TEXT` | `FK → orders(id)` | `NOT NULL` | — | Pesanan induk (`ON DELETE CASCADE`) |
| `variant_id` | `TEXT` | `FK → produk_varian(id)` | `NULL` | — | Referensi varian (`ON DELETE SET NULL`) |
| `product_name` | `TEXT` | — | `NOT NULL` | — | Snapshot nama produk saat transaksi |
| `ukuran` | `TEXT` | — | `NULL` | — | Snapshot ukuran varian |
| `product_image` | `TEXT` | — | `NULL` | — | Snapshot path gambar produk |
| `price` | `DECIMAL` | — | `NOT NULL` | — | Snapshot harga satuan saat transaksi |
| `qty` | `INTEGER` | — | `NOT NULL` | `1` | Jumlah unit dibeli |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu item tercatat |

- **Indeks**: `order_items_order_id_idx` (`(order_id)`).

---

#### 13. Tabel `shipment_events` (`ShipmentEvent` — 6 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik event pelacakan |
| `order_id` | `TEXT` | `FK → orders(id)` | `NOT NULL` | — | Pesanan terkait (`ON DELETE CASCADE`) |
| `tracking_number` | `TEXT` | `INDEX` | `NOT NULL` | — | Nomor resi yang dilacak |
| `status` | `TEXT` | — | `NOT NULL` | — | Status pengiriman (`confirmed`, `picking_up`, `picked`, `in_transit`, `dropping_off`, `delivered`, `returned`) |
| `note` | `TEXT` | — | `NOT NULL` | — | Deskripsi riwayat pergerakan paket |
| `updated_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu status tercatat |

- **Indeks**: `shipment_events_order_id_updated_at_idx` (`(order_id, updated_at DESC)`), `shipment_events_tracking_number_idx` (`(tracking_number)`).

---

#### 14. Tabel `shipping_areas` (`ShippingArea` — 7 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | — | ID wilayah (format Biteship/mock) |
| `name` | `TEXT` | `INDEX` | `NOT NULL` | — | Nama kecamatan |
| `city` | `TEXT` | `INDEX` | `NOT NULL` | — | Kota / kabupaten |
| `province` | `TEXT` | — | `NOT NULL` | — | Nama provinsi |
| `postal_code` | `TEXT` | `INDEX` | `NOT NULL` | — | Kode pos 5 digit |
| `zone` | `TEXT` | — | `NOT NULL` | — | Zona tarif ongkir mock (`balikpapan_local`, `kalimantan`, `jawa`, `bali_nusa`, `sulawesi`, `sumatera`, `maluku_papua`) |
| `label` | `TEXT` | — | `NOT NULL` | — | Label tampilan lengkap wilayah |

- **Indeks**: `shipping_areas_name_idx` (`(name)`), `shipping_areas_city_idx` (`(city)`), `shipping_areas_postal_code_idx` (`(postal_code)`).

---

#### 15. Tabel `promo_codes` (`PromoCode` — 13 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik promo |
| `code` | `TEXT` | `UNIQUE` | `NOT NULL` | — | Kode promo huruf kapital (3–50 karakter, `[A-Z0-9_]`) |
| `discount_type` | `TEXT` | — | `NOT NULL` | — | `'nominal'` atau `'percentage'` |
| `discount_value` | `DECIMAL` | — | `NOT NULL` | — | Besaran rupiah atau persen (`1–100` jika persentase) |
| `max_discount` | `DECIMAL` | — | `NULL` | — | Plafon diskon rupiah (khusus `percentage`) |
| `min_order_value` | `DECIMAL` | — | `NULL` | `0` | Minimal subtotal belanja |
| `start_date` | `DATETIME` | — | `NULL` | `CURRENT_TIMESTAMP` | Awal masa berlaku |
| `end_date` | `DATETIME` | — | `NULL` | — | Akhir masa berlaku (`NULL` = tanpa batas) |
| `usage_limit` | `INTEGER` | — | `NULL` | — | Kuota maksimal pemakaian (`NULL` = tak terbatas) |
| `used_count` | `INTEGER` | — | `NOT NULL` | `0` | Jumlah pemakaian aktual (di-increment saat checkout, di-decrement saat batal/retur) |
| `is_active` | `BOOLEAN` | — | `NOT NULL` | `true` | Status aktif kode promo |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu promo dibuat |
| `updated_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu promo diperbarui |

- **Indeks**: `promo_codes_code_key` (`UNIQUE (code)`).

---

### D. Domain Konten, Analitik & Audit

#### 16. Tabel `hero_banners` (`HeroBanner` — 10 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik banner |
| `image_url` | `TEXT` | — | `NOT NULL` | — | Path gambar banner (`/uploads/banners/...`) |
| `title` | `TEXT` | — | `NOT NULL` | — | Judul slide promosi |
| `subtitle` | `TEXT` | — | `NULL` | — | Subjudul opsional |
| `link_url` | `TEXT` | — | `NULL` | — | Tautan internal (`/kue-kering`) atau eksternal (`http://`/`https://`) |
| `promo_code` | `TEXT` | Ref. logis → `promo_codes(code)` | `NULL` | — | Badge kode promo yang ditampilkan di banner |
| `cta_text` | `TEXT` | — | `NULL` | `'Belanja Sekarang'` | Teks tombol CTA |
| `is_active` | `BOOLEAN` | — | `NOT NULL` | `true` | Status tampil di beranda |
| `sort_order` | `INTEGER` | — | `NOT NULL` | `0` | Urutan tampil (kecil → lebih awal) |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu banner dibuat |

- **Indeks**: `hero_banners_is_active_sort_order_idx` (`(is_active, sort_order)`).

---

#### 17. Tabel `fp_growth_rules` (`FpGrowthRule` — 9 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik aturan asosiasi |
| `product_a` | `TEXT` | `INDEX`, Ref. logis → `produk(nama_produk)` | `NOT NULL` | — | Produk anteseden pertama |
| `product_b` | `TEXT` | Ref. logis → `produk(nama_produk)` | `NOT NULL` | — | Produk konsekuen (rekomendasi) |
| `product_c` | `TEXT` | Ref. logis → `produk(nama_produk)` | `NULL` | — | Anteseden kedua untuk aturan 3-itemset |
| `support` | `DECIMAL` | — | `NOT NULL` | — | Proporsi transaksi memuat kombinasi |
| `confidence` | `DECIMAL` | — | `NOT NULL` | — | Peluang `product_b` dibeli saat anteseden dibeli |
| `lift` | `REAL` | — | `NOT NULL` | — | Rasio kekuatan asosiasi (`> 1` bermakna positif) |
| `batch_id` | `TEXT` | `INDEX` | `NULL` | — | Identitas batch perhitungan (mis. `seed-initial` / `batch-<ms>`) |
| `created_at` | `DATETIME` | — | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu aturan dihasilkan |

- **Indeks**: `fp_growth_rules_product_a_idx` (`(product_a)`), `fp_growth_rules_batch_id_idx` (`(batch_id)`).

---

#### 18. Tabel `audit_logs` (`AuditLog` — 9 kolom)

| Kolom | Tipe SQLite | Kunci / Constraint | Null | Default | Keterangan |
|---|---|---|---|---|---|
| `id` | `TEXT` | `PK` | `NOT NULL` | `uuid()` | ID unik catatan audit |
| `user_id` | `TEXT` | Ref. logis → `users(id_user)` | `NOT NULL` | — | Pelaku aksi (tanpa FK agar log tetap ada jika akun dihapus) |
| `user_email` | `TEXT` | — | `NOT NULL` | — | Snapshot email pelaku |
| `user_role` | `TEXT` | — | `NOT NULL` | — | Snapshot peran pelaku (`admin`/`owner`) |
| `action` | `TEXT` | — | `NOT NULL` | — | Jenis aksi (mis. `update_order_status`, `create_shipment`, `create_admin`) |
| `entity_type` | `TEXT` | `INDEX` | `NOT NULL` | — | Kategori entitas (`order`, `product`, `admin`, `promo`, `banner`) |
| `entity_id` | `TEXT` | — | `NULL` | — | ID entitas yang dimodifikasi |
| `details` | `JSONB` | — | `NULL` | — | Detail payload perubahan (sebelum/sesudah) dalam JSON |
| `created_at` | `DATETIME` | `INDEX` | `NOT NULL` | `CURRENT_TIMESTAMP` | Waktu aksi dicatat |

- **Indeks**: `audit_logs_entity_type_created_at_idx` (`(entity_type, created_at DESC)`), `audit_logs_created_at_idx` (`(created_at DESC)`).

---

## 4. Ringkasan Aturan Integritas Relasional

- **Foreign Key `ON DELETE CASCADE` (12 relasi)**: `auth_sessions.user_id`, `otp_codes.user_id`, `password_resets.user_id`, `admin_invites.user_id`, `addresses.user_id`, `produk_varian.produk_id`, `cart_items.user_id`, `cart_items.variant_id`, `order_items.order_id`, `reviews.produk_id`, `reviews.user_id`, `shipment_events.order_id`.
- **Foreign Key `ON DELETE SET NULL` (4 relasi)**: `admin_invites.invited_by`, `orders.user_id`, `order_items.variant_id`, `reviews.varian_id`.
- **Referensi Logis Tanpa FK (6 relasi)**: `orders.promo_code`, `orders.shipping_area_id`, `addresses.destination_id`, `hero_banners.promo_code`, `fp_growth_rules.(product_a, product_b, product_c)`, `audit_logs.user_id` — sengaja tidak dibuat FK agar data histori/audit/referensi tidak rusak saat data master diubah atau dihapus.

---

## 5. Skrip DDL SQLite Lengkap (Siap Eksekusi)

Gabungan DDL dari `20261215063702_init_sqlite` dan `20261229155905_fix_security_and_payment_bugs`:

```sql
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;

CREATE TABLE "users" (
    "id_user" TEXT NOT NULL PRIMARY KEY,
    "nama_user" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "no_hp" TEXT,
    "alamat" TEXT,
    "role" TEXT NOT NULL DEFAULT 'user',
    "password_hash" TEXT,
    "email_verified_at" DATETIME,
    "avatar_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "token_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "expires_at" DATETIME NOT NULL,
    "revoked_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "otp_codes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT,
    "email" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "pending_password_hash" TEXT,
    "pending_nama_user" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" DATETIME NOT NULL,
    "consumed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "otp_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "password_resets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" DATETIME NOT NULL,
    "consumed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "admin_invites" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "invited_by" TEXT,
    "token_hash" TEXT NOT NULL,
    "expires_at" DATETIME NOT NULL,
    "accepted_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "admin_invites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "admin_invites_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "users" ("id_user") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "addresses" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT 'Rumah',
    "recipient_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "postal_code" TEXT NOT NULL,
    "destination_id" TEXT NOT NULL,
    "destination_label" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "produk" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nama_produk" TEXT NOT NULL,
    "deskripsi" TEXT,
    "slug" TEXT NOT NULL,
    "foto_2" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "produk_varian" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "produk_id" TEXT NOT NULL,
    "ukuran" TEXT NOT NULL,
    "price" DECIMAL NOT NULL,
    "stok" INTEGER NOT NULL DEFAULT 0,
    "berat" INTEGER NOT NULL DEFAULT 500,
    "tinggi" DECIMAL DEFAULT 5,
    "diameter" DECIMAL DEFAULT 12,
    "img" TEXT,
    "foto_2" TEXT,
    "foto_3" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "produk_varian_produk_id_fkey" FOREIGN KEY ("produk_id") REFERENCES "produk" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "cart_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "variant_id" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cart_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "produk_varian" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "invoice_number" TEXT NOT NULL,
    "user_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "subtotal" DECIMAL NOT NULL DEFAULT 0,
    "discount" DECIMAL DEFAULT 0,
    "shipping_cost" DECIMAL DEFAULT 0,
    "grand_total" DECIMAL NOT NULL DEFAULT 0,
    "shipping_courier" TEXT,
    "payment_method" TEXT,
    "shipping_address" TEXT,
    "customer_note" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "shipping_city" TEXT,
    "midtrans_order_id" TEXT,
    "biteship_order_id" TEXT,
    "shipment_requested_at" DATETIME,
    "shipping_postal_code" TEXT,
    "tracking_number" TEXT,
    "total_weight" INTEGER,
    "total_length" INTEGER,
    "total_width" INTEGER,
    "total_height" INTEGER,
    "shipping_area_id" TEXT,
    "promo_code" TEXT,
    "notes" TEXT,
    CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "order_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order_id" TEXT NOT NULL,
    "variant_id" TEXT,
    "product_name" TEXT NOT NULL,
    "ukuran" TEXT,
    "product_image" TEXT,
    "price" DECIMAL NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "produk_varian" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "reviews" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "produk_id" TEXT NOT NULL,
    "varian_id" TEXT,
    "user_id" TEXT NOT NULL,
    "user_name" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL,
    "reply" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reviews_produk_id_fkey" FOREIGN KEY ("produk_id") REFERENCES "produk" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reviews_varian_id_fkey" FOREIGN KEY ("varian_id") REFERENCES "produk_varian" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id_user") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "hero_banners" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "image_url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "link_url" TEXT,
    "promo_code" TEXT,
    "cta_text" TEXT DEFAULT 'Belanja Sekarang',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "promo_codes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "discount_type" TEXT NOT NULL,
    "discount_value" DECIMAL NOT NULL,
    "max_discount" DECIMAL,
    "min_order_value" DECIMAL DEFAULT 0,
    "start_date" DATETIME DEFAULT CURRENT_TIMESTAMP,
    "end_date" DATETIME,
    "usage_limit" INTEGER,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "fp_growth_rules" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "product_a" TEXT NOT NULL,
    "product_b" TEXT NOT NULL,
    "product_c" TEXT,
    "support" DECIMAL NOT NULL,
    "confidence" DECIMAL NOT NULL,
    "lift" REAL NOT NULL,
    "batch_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "user_email" TEXT NOT NULL,
    "user_role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "details" JSONB,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "shipping_areas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "postal_code" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "label" TEXT NOT NULL
);

CREATE TABLE "shipment_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order_id" TEXT NOT NULL,
    "tracking_number" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shipment_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Indeks Unik (9) & Non-Unik (25)
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_role_idx" ON "users"("role");
CREATE UNIQUE INDEX "auth_sessions_refresh_token_hash_key" ON "auth_sessions"("refresh_token_hash");
CREATE INDEX "auth_sessions_user_id_revoked_at_idx" ON "auth_sessions"("user_id", "revoked_at");
CREATE INDEX "otp_codes_email_purpose_consumed_at_idx" ON "otp_codes"("email", "purpose", "consumed_at");
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");
CREATE INDEX "password_resets_user_id_consumed_at_idx" ON "password_resets"("user_id", "consumed_at");
CREATE UNIQUE INDEX "admin_invites_token_hash_key" ON "admin_invites"("token_hash");
CREATE INDEX "admin_invites_email_accepted_at_idx" ON "admin_invites"("email", "accepted_at");
CREATE INDEX "addresses_user_id_is_default_idx" ON "addresses"("user_id", "is_default");
CREATE UNIQUE INDEX "produk_slug_key" ON "produk"("slug");
CREATE INDEX "produk_nama_produk_idx" ON "produk"("nama_produk");
CREATE INDEX "produk_varian_produk_id_idx" ON "produk_varian"("produk_id");
CREATE INDEX "cart_items_user_id_idx" ON "cart_items"("user_id");
CREATE UNIQUE INDEX "cart_items_user_id_variant_id_key" ON "cart_items"("user_id", "variant_id");
CREATE UNIQUE INDEX "orders_invoice_number_key" ON "orders"("invoice_number");
CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at" DESC);
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at" DESC);
CREATE INDEX "orders_tracking_number_idx" ON "orders"("tracking_number");
CREATE INDEX "orders_biteship_order_id_idx" ON "orders"("biteship_order_id");
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");
CREATE INDEX "reviews_produk_id_created_at_idx" ON "reviews"("produk_id", "created_at" DESC);
CREATE UNIQUE INDEX "reviews_produk_id_user_id_key" ON "reviews"("produk_id", "user_id");
CREATE INDEX "hero_banners_is_active_sort_order_idx" ON "hero_banners"("is_active", "sort_order");
CREATE UNIQUE INDEX "promo_codes_code_key" ON "promo_codes"("code");
CREATE INDEX "fp_growth_rules_product_a_idx" ON "fp_growth_rules"("product_a");
CREATE INDEX "fp_growth_rules_batch_id_idx" ON "fp_growth_rules"("batch_id");
CREATE INDEX "audit_logs_entity_type_created_at_idx" ON "audit_logs"("entity_type", "created_at" DESC);
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);
CREATE INDEX "shipping_areas_name_idx" ON "shipping_areas"("name");
CREATE INDEX "shipping_areas_city_idx" ON "shipping_areas"("city");
CREATE INDEX "shipping_areas_postal_code_idx" ON "shipping_areas"("postal_code");
CREATE INDEX "shipment_events_order_id_updated_at_idx" ON "shipment_events"("order_id", "updated_at" DESC);
CREATE INDEX "shipment_events_tracking_number_idx" ON "shipment_events"("tracking_number");
```
