# DapoerDjawa (100% Lokal)

Aplikasi full-stack e-commerce kue kering rumahan **DapoerDjawa** (Balikpapan) yang berjalan **100% lokal / offline**.

## Tech Stack

| Bagian | Teknologi |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 (`http://localhost:3000`) |
| Backend | NestJS 11, TypeScript, Swagger (`http://localhost:3001`, Docs: `/api/docs`) |
| Database & ORM | PostgreSQL Native (`127.0.0.1:5432/dapoerdjawa_local`), Prisma ORM 6, `psql` CLI |
| Fitur Lokal | JWT HttpOnly Cookie (`@gmail.com`), Mock Payment & Shipping, Disk Storage (`backend/uploads/`), NestJS SSE, Mailpit / Console OTP |

---

## Prasyarat

- **Git**
- **Node.js v20+** (disarankan v22 LTS) & **npm**
- **PostgreSQL 15+** (diuji pada PostgreSQL 19; disarankan set password user `postgres` = `123` agar langsung cocok dengan `.env`)
- *(Mailpit untuk Windows x64 sudah disertakan langsung di folder `mailpit-windows-amd64/`, tidak perlu install terpisah.)*

---

## Cara Menjalankan di PC / Laptop Lain

### 1. Clone Repository

```powershell
git clone https://github.com/RahmatRohmatDoni/DapoerDjawa-Local.git DapoerDjawa
Set-Location DapoerDjawa
```

### 2. Buat Database Kosong (`dapoerdjawa_local`)

Pastikan service PostgreSQL berjalan, lalu buat database via `psql` (atau lewat pgAdmin 4):

```powershell
$env:PGPASSWORD = "123"
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -c "CREATE DATABASE dapoerdjawa_local;"
```

*(Sesuaikan angka versi folder PostgreSQL dan password jika berbeda. Jika password/port PostgreSQL di PC baru bukan `postgres:123` / `5432`, ubah `DATABASE_URL` di `backend/.env`.)*

### 3. Install Dependency, Migrasi, & Seed Database

File `backend/.env` dan `frontend/.env.local` sudah ikut di repository.

```powershell
# Backend
Set-Location backend
npm install
npx prisma migrate deploy
npm run db:seed

# Frontend
Set-Location ..\frontend
npm install
```

> `npm run db:seed` otomatis menyalin 36 foto produk + 5 banner dari `frontend/public/foto/` ke `backend/uploads/`, membuat akun awal, 12 produk (24 varian stok 50), 5 banner, 4 promo, dan 63 wilayah pengiriman. Jika ingin 876 transaksi historis & aturan FP-Growth ikut terisi saat seed, salin `Data Penjualan\data_penjualan_dapoerdjawa.csv` ke folder `Data Penjualan\` sebelum menjalankan `npm run db:seed`.

### 4. Jalankan Aplikasi (PowerShell)

**Terminal 1 — Backend (`http://localhost:3001`)**
```powershell
Set-Location backend
npm run start:dev
```

**Terminal 2 — Frontend (`http://localhost:3000`)**
```powershell
Set-Location frontend
npm run dev
```

**Terminal 3 *(Opsional)* — Mailpit Email Lokal (`http://localhost:8025`)**
```powershell
.\mailpit-windows-amd64\mailpit.exe
```
*(Menangkap email OTP registrasi, reset password, dan undangan admin ke `http://localhost:8025`. Jika tidak dinyalakan, OTP & tautan tetap tercetak di terminal backend.)*

---

## Sinkronisasi Antar PC / Laptop

- **Update kode**: `git pull` → jalankan `npm install` jika `package.json` berubah → jalankan `npx prisma migrate deploy` di `backend/` jika folder `prisma/migrations/` berubah → restart server.
- **Samakan isi data database antar PC *(opsional)***: database PostgreSQL lokal tidak ikut Git. Export di PC asal lalu restore di PC tujuan:
  ```powershell
  # Export di PC asal
  $env:PGPASSWORD = "123"
  & "C:\Program Files\PostgreSQL\19\bin\pg_dump.exe" -h 127.0.0.1 -p 5432 -U postgres -d dapoerdjawa_local --clean --if-exists -f "dapoerdjawa_local.sql"

  # Restore di PC tujuan
  $env:PGPASSWORD = "123"
  $env:PGCLIENTENCODING = "UTF8"
  & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d dapoerdjawa_local -f "dapoerdjawa_local.sql"
  ```
  *(Jika ada foto baru yang di-upload lewat dashboard, salin juga folder `backend/uploads/`.)*

---

## Endpoint & Akun Awal (Seeded)

- **Storefront**: `http://localhost:3000`
- **Dashboard**: `http://localhost:3000/dashboard`
- **Swagger API**: `http://localhost:3001/api/docs`
- **Mailpit Inbox**: `http://localhost:8025`

| Peran | Email | Password |
| --- | --- | --- |
| Customer | `rahmatrohmatdoni@gmail.com` | `mamatkeren123` |
| Admin | `admindapoerdjawa@gmail.com` | `admin123` |
| Owner | `ownerdapoerdjawa@gmail.com` | `owner123` |

Kode promo aktif: `LEBARAN26`, `IMLEK26`, `NATAL26`, `HAMPERS26`.

---

## Troubleshooting Cepat

- **`P1000` (Authentication failed)**: Sesuaikan user/password `DATABASE_URL` di `backend/.env` dengan PostgreSQL di PC tersebut.
- **`P1001` (Can't reach database)**: Jalankan service `postgresql-x64-*` di Windows Services (`services.msc`).
- **Foto produk/banner 404**: Jalankan `npm run db:seed` di `backend/` agar aset disalin ke `backend/uploads/`.
- **Login gagal / 401**: Pastikan `JWT_SECRET` di `backend/.env` dan `frontend/.env.local` sama, dan akses lewat `http://localhost:3000`.
