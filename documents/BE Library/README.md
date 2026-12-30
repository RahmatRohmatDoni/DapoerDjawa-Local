# Catatan Library Backend — DapoerDjawa

VERSI      1.0
TANGGAL    30 Desember 2026
PROYEK     DapoerDjawa Local — backend NestJS 11, Prisma ORM 6, SQLite, TypeScript 5.8
STATUS     Aktif — sinkron dengan skema Prisma, migrasi SQLite, dan modul backend berjalan

Folder ini berisi catatan referensi library dan penyimpanan data di sisi backend **DapoerDjawa**, dengan fokus utama pada penggunaan **database SQLite** melalui **Prisma ORM** di atas **NestJS 11**. Seluruh contoh konfigurasi, skema, dan pola query disesuaikan langsung dengan aturan bisnis di `documents/PRD`, `documents/System Design`, dan `documents/ERD`.

## Daftar isi

| File | Isi | Baca saat |
|---|---|---|
| [`01-sqlite-prisma.md`](./01-sqlite-prisma.md) | Database SQLite + Prisma ORM 6 di NestJS 11: `DATABASE_URL`, `PRAGMA` WAL/FK/timeout, pemetaan 18 tabel ERD, perbedaan SQLite vs PostgreSQL, transaksi atomik (`$transaction` + `updateMany`), migrasi, seeding, dan troubleshooting | Mengubah skema database, menulis query/transaksi, migrasi, atau debugging SQLite |
| [`02-design-table-sqlite.md`](./02-design-table-sqlite.md) | Rancangan fisik lengkap 18 tabel SQLite (181 kolom, 16 FK, 9 Unique, 34 Indeks) berdasarkan ERD beserta diagram relasi Mermaid dan skrip DDL SQLite siap eksekusi | Melihat detail kolom/tipe/constraint tiap tabel atau membuat ulang skema SQLite dari nol |

## Ringkasan paket backend terpasang

Versi paket pada `backend/package.json` (runtime host Node 24, NestJS 11):

| Paket | Versi (`package.json`) | Peran utama |
|---|---|---|
| `prisma` / `@prisma/client` | `^6.19.0` (terpasang `6.19.3`) | ORM, skema relasional, migrasi SQLite, query type-safe |
| `@nestjs/core` / `@nestjs/common` | `^11.1.0` | Framework REST API modular (Controller, Service, Guard, Filter) |
| `@nestjs/config` | `^4.0.0` | Pembacaan variabel lingkungan dari `backend/.env` |
| `@nestjs/throttler` | `^6.7.1` | Rate limiting endpoint publik & autentikasi |
| `@nestjs/swagger` | `^11.4.7` | Dokumentasi OpenAPI lokal di `/api/docs` |
| `class-validator` / `class-transformer` | `^0.14.1` / `^0.5.1` | Validasi DTO & transformasi payload pada `ValidationPipe` |
| `bcryptjs` / `jsonwebtoken` / `cookie-parser` | `^3.0.2` / `^9.0.2` / `^1.4.7` | Hash password, JWT access token, HttpOnly cookie sesi |
| `helmet` / `compression` | `^8.3.0` / `^1.8.2` | Header keamanan HTTP dan kompresi respons |
| `multer` | `^2.0.2` | Upload gambar produk & hero banner ke disk lokal (`uploads/`) |
| `nodemailer` | `^7.0.3` | Pengiriman OTP, reset password, dan undangan admin via Mailpit/SMTP |
| `tsx` | `^4.20.3` | Eksekusi skrip TypeScript (`prisma/seed.ts`) |

## Perintah cepat database SQLite

```bash
cd backend

# Generate Prisma Client setelah mengubah schema.prisma
npx prisma generate

# Membuat dan menerapkan migrasi SQLite baru
npm run db:migrate

# Mengisi data awal (akun, 12 produk / 24 varian, 63 wilayah, banner, promo, historis & FP-Growth)
npm run db:seed

# Reset total database lokal dan terapkan ulang seluruh migrasi
npm run db:reset

# Membuka antarmuka visual isi tabel SQLite di browser
npx prisma studio
```

## Peta fitur → kebutuhan SQLite / Prisma

| Domain / Fitur (PRD) | Tabel SQLite terkait | Pola Prisma utama |
|---|---|---|
| Registrasi, OTP & Keamanan Sesi (`PRD-001`–`PRD-003`) | `users`, `auth_sessions`, `otp_codes`, `password_resets` | Transaksi konsumsi OTP sekali pakai, rotasi `refresh_token_hash`, kenaikan `token_version` |
| Profil & Buku Alamat (`PRD-004`) | `users`, `addresses`, `shipping_areas` | Reset `is_default` lama lalu set default baru dalam `$transaction` |
| Katalog, Keranjang & Promo (`PRD-005`–`PRD-007`) | `produk`, `produk_varian`, `cart_items`, `promo_codes` | Unique composite `@@unique([user_id, variant_id])`, validasi `min_order_value` & `usage_limit` |
| Checkout, Midtrans & Biteship (`PRD-008`–`PRD-012`) | `orders`, `order_items`, `shipment_events`, `produk_varian`, `promo_codes` | Atomic stock decrement (`stok >= qty`), simpan `midtrans_order_id` & `biteship_order_id`, pemulihan stok saat batal/retur |
| Ulasan & Bundling FP-Growth (`PRD-013`–`PRD-014`, `PRD-018`) | `reviews`, `fp_growth_rules`, `orders`, `order_items` | Unique `@@unique([produk_id, user_id])`, rebuild batch aturan FP-Growth dalam `$transaction` |
| Manajemen Admin, Banner, Promo & Audit (`PRD-015`–`PRD-022`) | `hero_banners`, `promo_codes`, `admin_invites`, `audit_logs` | Role guard, pencabutan `admin_invites`, pencatatan metadata JSON di `audit_logs` |

## Konvensi folder backend terkait database

```text
backend/
  prisma/
    schema.prisma              # Definisi datasource SQLite & 18 model tabel
    dev.db                     # File database SQLite lokal (jangan di-commit ke Git)
    dev.db-wal / dev.db-shm    # File sementara SQLite mode WAL (otomatis)
    seed.ts                    # Seeder data awal + impor historis CSV + FP-Growth
    shipping-areas.data.ts     # 63 wilayah tujuan & 7 zona ongkir mock
    migrations/                # Riwayat DDL migrasi SQLite (di-commit ke Git)
      migration_lock.toml      # provider = "sqlite"
      20261215063702_init_sqlite/
      20261229155905_fix_security_and_payment_bugs/
  src/
    prisma/
      prisma.module.ts         # Global PrismaModule
      prisma.service.ts        # Koneksi PrismaClient + PRAGMA WAL/timeout/FK
    common/
      filters/http-exception.filter.ts  # Pemetaan error Prisma (P1001, P2000, P2002, P2003, P2025)
```

## Referensi utama

- Prisma ORM (SQLite connector): https://www.prisma.io/docs/orm/overview/databases/sqlite
- SQLite PRAGMA & WAL Mode: https://www.sqlite.org/wal.html
- NestJS + Prisma Recipe: https://docs.nestjs.com/recipes/prisma
- ERD DapoerDjawa (18 tabel): [`../ERD/ERD - DapoerDjawa.md`](../ERD/ERD%20-%20DapoerDjawa.md)
