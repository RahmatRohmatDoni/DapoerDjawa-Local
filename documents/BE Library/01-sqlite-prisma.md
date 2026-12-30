# SQLite + Prisma ORM — Catatan Library Backend

VERSI      1.0
TANGGAL    30 Desember 2026
PROYEK     DapoerDjawa Local — backend NestJS 11, TypeScript 5.8
PAKET      prisma 6.19.3, @prisma/client 6.19.3, tsx 4.20.3
DIVERIFIKASI  Sinkron dengan `backend/prisma/schema.prisma`, `backend/src/prisma/prisma.service.ts`, dan 260 unit test Jest yang lulus

SQLite adalah sistem basis data relasional berbasis file (*embedded RDBMS*) yang tidak memerlukan server database terpisah maupun Docker. Di **DapoerDjawa Local**, SQLite dikelola melalui **Prisma ORM 6** di dalam **NestJS 11** sehingga seluruh 18 tabel ERD berjalan 100% lokal dalam satu file `backend/prisma/dev.db` dengan dukungan transaksi ACID, *foreign key*, dan mode WAL untuk akses paralel yang aman.

---

## 1. Alasan memilih SQLite untuk DapoerDjawa Local

| Aspek | Keuntungan SQLite di proyek ini |
|---|---|
| **Tanpa instalasi server** | Tidak perlu install PostgreSQL/MySQL atau Docker; cukup `npm install` + `npx prisma migrate dev`. |
| **Portabel (1 file)** | Seluruh tabel, indeks, dan data tersimpan di `backend/prisma/dev.db`. Mudah dibackup atau di-reset kapan saja. |
| **Kompatibel penuh dengan Prisma** | Skema model tetap deklaratif di `schema.prisma`; bila suatu saat naik ke PostgreSQL untuk produksi skala besar, mayoritas kode service NestJS tidak berubah. |
| **Cepat untuk lokal & pengujian** | Baca/tulis langsung ke disk lokal tanpa latensi jaringan TCP. |

---

## 2. Instalasi dan konfigurasi awal

### 2.1 Dependensi (`backend/package.json`)

```bash
cd backend
npm i @prisma/client@^6.19.0
npm i -D prisma@^6.19.0 tsx@^4.20.3
```

Skrip yang tersedia di `backend/package.json`:

```json
{
  "scripts": {
    "build": "prisma generate && tsc -p tsconfig.build.json",
    "postinstall": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:seed": "tsx prisma/seed.ts",
    "db:reset": "prisma migrate reset --force"
  },
  "prisma": {
    "seed": "tsx prisma/seed.ts"
  }
}
```

### 2.2 Variabel lingkungan (`backend/.env`)

```env
DATABASE_URL="file:./dev.db"
```

> **Catatan path Prisma + SQLite:** Path relatif `file:./dev.db` dihitung **relatif terhadap lokasi file `schema.prisma`** (`backend/prisma/`), sehingga file database dibuat di `backend/prisma/dev.db`, bukan di root `backend/`.

### 2.3 Konfigurasi Datasource (`backend/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}
```

Pastikan `backend/prisma/migrations/migration_lock.toml` juga berisi:

```toml
provider = "sqlite"
```

---

## 3. Integrasi NestJS & PRAGMA Wajib SQLite

Secara default, SQLite menonaktifkan penegakan *foreign key* pada setiap koneksi baru dan menggunakan mode jurnal `DELETE` yang rentan error `SQLITE_BUSY` saat ada beberapa request bersamaan (misalnya checkout + webhook + SSE).

Karena itu, `backend/src/prisma/prisma.service.ts` wajib menjalankan 3 `PRAGMA` segera setelah `$connect()`:

```ts
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    await this.$connect();
    // Aktifkan WAL mode, busy timeout, dan penegakan foreign key
    await this.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await this.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
    await this.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
```

Fungsi masing-masing `PRAGMA`:

| PRAGMA | Nilai | Fungsi |
|---|---|---|
| `journal_mode` | `WAL` | Mengizinkan pembacaan paralel saat ada operasi tulis (menghasilkan file pendamping `dev.db-wal` dan `dev.db-shm`). |
| `busy_timeout` | `5000` | Menunggu hingga 5 detik saat database terkunci oleh transaksi lain sebelum melempar error `SQLITE_BUSY`. |
| `foreign_keys` | `ON` | Menegakkan seluruh 16 relasi `FOREIGN KEY` (`ON DELETE CASCADE` / `SET NULL`) sesuai ERD. |

---

## 4. Pemetaan 18 Tabel ERD DapoerDjawa di SQLite

Seluruh 18 model di `backend/prisma/schema.prisma` dikelompokkan dalam 4 domain:

### 4.1 Domain Akun & Keamanan (6 tabel)
- `users` (`User`) — identitas akun (`user`, `admin`, `owner`), `password_hash`, `email_verified_at`, `token_version`.
- `auth_sessions` (`AuthSession`) — sesi login aktif per perangkat (`refresh_token_hash` unik, `revoked_at`, `expires_at`).
- `otp_codes` (`OtpCode`) — OTP 6 digit verifikasi pendaftaran (`code_hash`, `pending_password_hash`, `pending_nama_user`, `attempts`, `consumed_at`).
- `password_resets` (`PasswordReset`) — token sekali pakai reset password (`token_hash` unik, `consumed_at`).
- `admin_invites` (`AdminInvite`) — undangan/promosi admin berlaku 48 jam (`token_hash` unik, `accepted_at`).
- `addresses` (`Address`) — buku alamat pengguna dengan `destination_id` (area Biteship/mock) dan `is_default`.

### 4.2 Domain Katalog, Keranjang & Ulasan (4 tabel)
- `produk` (`Produk`) — induk kue kering (`nama_produk`, `slug` unik, `deskripsi`).
- `produk_varian` (`ProdukVarian`) — varian ukuran (`300gr`/`500gr`), `price` (`Decimal`), `stok`, `berat`, `tinggi`, `diameter`, 3 foto.
- `cart_items` (`CartItem`) — keranjang belanja, unik per `(user_id, variant_id)`.
- `reviews` (`Review`) — ulasan & rating 1–5 + balasan admin, unik per `(produk_id, user_id)`.

### 4.3 Domain Pesanan, Pembayaran & Pengiriman (5 tabel)
- `orders` (`Order`) — kepala pesanan: `invoice_number` unik, `status`, nilai (`subtotal`, `discount`, `shipping_cost`, `grand_total`), `midtrans_order_id`, `biteship_order_id`, `tracking_number`, dimensi paket.
- `order_items` (`OrderItem`) — snapshot produk & harga saat checkout (`variant_id` boleh `NULL` dengan `onDelete: SetNull` agar histori tetap utuh jika varian dihapus).
- `shipment_events` (`ShipmentEvent`) — riwayat pergerakan resi pengiriman (khususnya mode mock).
- `shipping_areas` (`ShippingArea`) — 63 kecamatan contoh & 7 zona ongkir lokal (`balikpapan_local`, `kalimantan`, `jawa`, `bali_nusa`, `sulawesi`, `sumatera`, `maluku_papua`).
- `promo_codes` (`PromoCode`) — kode kupon (`code` unik), `discount_type`, `discount_value`, `max_discount`, `min_order_value`, `usage_limit`, `used_count`.

### 4.4 Domain Konten, Analitik & Audit (3 tabel)
- `hero_banners` (`HeroBanner`) — slide promosi beranda (`sort_order`, `is_active`, `promo_code`, `link_url`).
- `fp_growth_rules` (`FpGrowthRule`) — hasil tambang aturan asosiasi bundling (`product_a`, `product_b`, `product_c`, `support`, `confidence`, `lift`, `batch_id`).
- `audit_logs` (`AuditLog`) — rekam jejak aksi admin/owner dengan kolom `details Json?`.

---

## 5. Perbedaan & Aturan Penting SQLite vs PostgreSQL di Prisma

Saat menulis kode backend dengan SQLite, perhatikan 6 aturan berikut agar tidak muncul bug:

1. **Tidak ada `enum` native di SQLite**
   - Semua status (`status`, `role`, `discount_type`, `purpose`) disimpan sebagai `String` di Prisma dan divalidasi ketat lewat `class-validator` (`@IsIn([...])`) serta state machine di service (`VALID_TRANSITIONS`, `PAYMENT_TERMINAL_STATUSES`).
2. **Konversi `Decimal` ke `number` sebelum dikirim ke JSON**
   - Prisma mengembalikan kolom `Decimal` (`price`, `subtotal`, `grand_total`, `discount`, `shipping_cost`) sebagai objek `Prisma.Decimal`. Selalu konversi dengan `Number(val)` di service sebelum dikembalikan ke frontend.
3. **Pencarian teks `contains` tanpa `mode: 'insensitive'`**
   - Prisma pada konektor SQLite **tidak mendukung** opsi `{ contains: q, mode: 'insensitive' }` (khusus PostgreSQL/MongoDB). Di SQLite, operator `LIKE` untuk karakter ASCII secara bawaan sudah *case-insensitive*, sehingga cukup tulis `{ contains: q }`.
4. **Normalisasi data unik di lapisan aplikasi**
   - Kolom unik seperti `email` dan `promo_codes.code` wajib dinormalisasi (`.trim().toLowerCase()` untuk email, `.trim().toUpperCase()` untuk kode promo) sebelum `findUnique`/`create` agar tidak lolos duplikasi beda kapitalisasi.
5. **Kolom `Json` di SQLite**
   - Prisma menyimpan `Json` (`AuditLog.details`) sebagai teks JSON valid di SQLite; query filter JSON dalam (`path`) terbatas dibanding PostgreSQL JSONB, jadi filter audit dilakukan lewat kolom terindeks (`entity_type`, `created_at`).
6. **Batas konkurensi tulis (*single writer*)**
   - SQLite hanya memproses satu transaksi tulis dalam satu waktu. **Jangan pernah** menjalankan `fetch()` HTTP eksternal (Midtrans/Biteship) atau pengiriman email di dalam `prisma.$transaction(...)` agar lock tulis tetap singkat (hitungan milidetik). Pola di `OrdersService` dan `BiteshipService` memisahkan HTTP call di luar transaksi DB.

---

## 6. Pola Query & Transaksi Atomik yang Dipakai di DapoerDjawa

### 6.1 Pengurangan stok & kuota promo secara atomik (Checkout)

Hindari pola *read-then-write* tanpa penjagaan kondisi. Gunakan `updateMany` dengan syarat kondisi di klausa `where` di dalam `$transaction`:

```ts
await this.prisma.$transaction(async (tx) => {
  for (const item of cartItems) {
    const updated = await tx.produkVarian.updateMany({
      where: {
        id: item.variant_id,
        stok: { gte: item.qty }, // gagal aman jika stok tidak cukup saat race
      },
      data: { stok: { decrement: item.qty } },
    });
    if (updated.count === 0) {
      throw new BadRequestException(`Stok ${item.product_name} tidak mencukupi`);
    }
  }

  await tx.order.create({ /* ... */ });
});
```

### 6.2 Konsumsi token/OTP sekali pakai (*atomic claim*)

```ts
const consumed = await tx.otpCode.updateMany({
  where: {
    id: otp.id,
    consumed_at: null,
    attempts: { lt: 5 },
    expires_at: { gt: now },
  },
  data: { consumed_at: now },
});
if (consumed.count !== 1) {
  throw new BadRequestException('Kode OTP tidak valid atau sudah digunakan.');
}
```

### 6.3 Transisi status pesanan aman dari race condition

```ts
const res = await tx.order.updateMany({
  where: { id: orderId, status: currentStatus },
  data: { status: newStatus },
});
if (res.count === 0) {
  throw new ConflictException('Status pesanan berubah secara bersamaan, silakan muat ulang.');
}
```

---

## 7. Alur Kerja Migrasi & Seeding

### 7.1 Riwayat migrasi aktif
1. `20261215063702_init_sqlite` — inisialisasi seluruh 18 tabel, 16 FK, 9 unique constraint, dan 34 indeks.
2. `20261229155905_fix_security_and_payment_bugs` — penambahan `otp_codes.pending_password_hash`, `otp_codes.pending_nama_user`, dan `orders.midtrans_order_id`.

### 7.2 Menambah atau mengubah kolom

```bash
cd backend

# 1. Edit backend/prisma/schema.prisma
# 2. Buat & terapkan migrasi SQLite baru + regenerasi Prisma Client
npx prisma migrate dev --name nama_perubahan_deskriptif

# 3. Verifikasi tipe TypeScript & unit test
npm run lint
npm test
```

### 7.3 Mengisi data awal (`prisma/seed.ts`)

```bash
cd backend
npm run db:seed
```

Seeder bersifat idempoten (`upsert` / cek keberadaan) dan menyiapkan:
- 3 akun uji terverifikasi (`owner`, `admin`, `user`) + 1 akun historis terkunci.
- 63 wilayah tujuan (`shipping_areas`) dengan ID Balikpapan Selatan resmi Biteship (`IDNP15IDNC19IDND1519IDZ76114`).
- 12 produk kue kering (24 varian `300gr` & `500gr`, stok awal 50) + salin aset gambar ke `backend/uploads/`.
- 5 hero banner aktif, 4 kode promo (`LEBARAN26`, `IMLEK26`, `NATAL26`, `HAMPERS26`).
- Impor transaksi historis dari `docs/data/data_penjualan_dapoerdjawa.csv` dan pembangkitan aturan awal FP-Growth (`fp_growth_rules`).

---

## 8. Pemetaan Error Prisma & Troubleshooting

`backend/src/common/filters/http-exception.filter.ts` memetakan kode error Prisma menjadi respons HTTP yang aman (tanpa membocorkan skema internal):

| Kode Prisma | HTTP Status | Arti di aplikasi |
|---|---|---|
| `P1001` | `503 Service Unavailable` | Database tidak dapat diakses |
| `P2000` | `400 Bad Request` | Nilai kolom terlalu panjang |
| `P2002` | `409 Conflict` | Pelanggaran constraint unik (mis. email, slug, atau kode promo duplikat) |
| `P2003` | `400 Bad Request` | Pelanggaran foreign key (referensi ID tidak ditemukan) |
| `P2025` | `404 Not Found` | Record yang diupdate/dihapus tidak ditemukan |

### Troubleshooting umum SQLite

- **Error `SQLITE_BUSY: database is locked`**: Pastikan tidak ada proses lain yang menahan transaksi panjang (mis. `prisma studio` atau proses `node` lama yang masih aktif). `PRAGMA journal_mode = WAL` dan `busy_timeout = 5000` di `PrismaService` sudah menangani konkurensi normal.
- **File `dev.db-wal` dan `dev.db-shm` muncul di `backend/prisma/`**: Ini normal saat mode WAL aktif; keduanya otomatis digabung saat koneksi ditutup bersih dan sudah diabaikan oleh `.gitignore`.
- **Database lokal rusak / ingin mulai bersih**: Jalankan `npm run db:reset` di folder `backend` (otomatis menghapus `dev.db`, menerapkan semua migrasi, dan menjalankan `seed.ts`).
- **Jangan commit `dev.db` ke Git**: Yang di-commit hanya `prisma/schema.prisma`, `prisma/migrations/**`, dan `prisma/seed.ts`.
