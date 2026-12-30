# DapoerDjawa (Lokal)

Aplikasi full-stack e-commerce kue kering rumahan **DapoerDjawa** (Balikpapan) yang berjalan lokal di satu mesin.

## Tech Stack

| Bagian | Teknologi |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 (`http://localhost:3000`) |
| Backend | NestJS 11, TypeScript, Swagger (`http://localhost:3001`, Docs: `/api/docs`) |
| Database & ORM | SQLite (`backend/prisma/dev.db`), Prisma ORM 6 |
| Pembayaran | Midtrans Snap — sandbox (`MIDTRANS_IS_PRODUCTION=false`) atau mock lokal |
| Pengiriman | Biteship (`biteship_test.` key = sandbox) atau mock lokal |
| Fitur Lokal | JWT HttpOnly Cookie (`@gmail.com`), Disk Storage (`backend/uploads/`), NestJS SSE, Mailpit / Console OTP |

## Struktur Folder

```
backend/                 NestJS API + Prisma (schema, migrasi, seed) + SQLite dev.db
frontend/                Next.js storefront + dashboard admin
docs/prd/                Dokumen PRD (per fitur + gabungan)
docs/data/               Dataset penjualan historis (CSV + XLSX, tidak masuk Git)
tools/mailpit/           mailpit.exe untuk email lokal (opsional)
.github/workflows/ci.yml CI: typecheck + test backend, lint + build frontend
```

## Prasyarat

- **Git**
- **Node.js v20+** (disarankan v22 LTS) & **npm**
- *(Opsional)* Mailpit untuk Windows x64 sudah disertakan di `tools/mailpit/mailpit.exe`

## Cara Menjalankan

### 1. Clone Repository

```powershell
git clone https://github.com/RahmatRohmatDoni/DapoerDjawa-Local.git DapoerDjawa
Set-Location DapoerDjawa
```

### 2. Install Dependency, Migrasi, & Seed Database

File `backend/.env` dan `frontend/.env.local` sudah ikut di repository (mode sandbox Midtrans + Biteship).

```powershell
# Backend
Set-Location backend
npm install                 # otomatis menjalankan prisma generate
npx prisma migrate deploy
npm run db:seed

# Frontend
Set-Location ..\frontend
npm install
```

> `npm run db:seed` menyalin 36 foto produk + 5 banner dari `frontend/public/foto/` ke `backend/uploads/`, membuat akun awal, 12 produk (24 varian stok 50), 5 banner, 4 promo, 63 wilayah pengiriman, dan mengimpor 876 transaksi historis dari `docs/data/data_penjualan_dapoerdjawa.csv` bila file ada.

### 3. Jalankan Aplikasi (PowerShell)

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
.\tools\mailpit\mailpit.exe
```
*(Menangkap email OTP registrasi, reset password, dan undangan admin ke `http://localhost:8025`. Jika tidak dinyalakan, OTP & tautan tetap tercetak di terminal backend.)*

## Mode Pembayaran & Pengiriman

| Mode | Backend `.env` | Frontend `.env.local` | Perilaku |
| --- | --- | --- | --- |
| Sandbox (default repo) | `PAYMENT_PROVIDER=midtrans`, `SHIPPING_PROVIDER=biteship`, `MIDTRANS_IS_PRODUCTION=false` | `NEXT_PUBLIC_PAYMENT_PROVIDER=midtrans`, `NEXT_PUBLIC_SHIPPING_PROVIDER=biteship`, `NEXT_PUBLIC_MIDTRANS_ENV=sandbox` | Snap sandbox Midtrans + API Biteship sandbox (`biteship_test.` key). Uang & ongkir tidak nyata. |
| Mock (offline penuh) | `PAYMENT_PROVIDER=mock`, `SHIPPING_PROVIDER=mock` | `NEXT_PUBLIC_PAYMENT_PROVIDER=mock`, `NEXT_PUBLIC_SHIPPING_PROVIDER=mock` | Tanpa internet/akun: popup simulasi (`/payment/mock/simulate`) dan simulasi status kirim (`/biteship/mock/advance`). |

- Endpoint mock hanya aktif saat provider = `mock` (selain itu 403).
- Sandbox Midtrans/Biteship mengirim webhook ke URL publik, bukan localhost. Untuk update status otomatis saat lokal, jalankan tunnel (cloudflared/ngrok) ke port 3001 lalu set:
  - Midtrans Notification URL: `https://<tunnel>/payment/webhook`
  - Biteship Webhook URL: `https://<tunnel>/biteship/webhook`
- Frontend membaca `NEXT_PUBLIC_*` dan CSP `next.config.ts` saat build, jadi setelah mengubah `frontend/.env.local` jalankan ulang `npm run dev` / `npm run build`.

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

## Sinkronisasi Antar PC / Laptop

- **Update kode**: `git pull` → `npm install` jika `package.json` berubah → `npx prisma migrate deploy` di `backend/` jika migrasi bertambah → restart server.
- **Database SQLite**: file `backend/prisma/dev.db` tidak ikut Git. Salin file itu (dan folder `backend/uploads/` bila ada upload baru) untuk memindahkan data.
- **Reset database**: hentikan backend, hapus `backend/prisma/dev.db`, lalu `npx prisma migrate deploy && npm run db:seed`.

## Troubleshooting Cepat

- **`SQLITE_BUSY` / database terkunci**: pastikan tidak ada dua proses backend berjalan; hentikan `start:dev` lalu jalankan ulang.
- **Foto produk/banner 404**: jalankan `npm run db:seed` di `backend/` agar aset disalin ke `backend/uploads/`.
- **Login gagal / 401**: pastikan `JWT_SECRET` di `backend/.env` dan `frontend/.env.local` sama, dan akses lewat `http://localhost:3000`.
- **Snap popup tidak muncul / diblokir CSP**: pastikan `NEXT_PUBLIC_PAYMENT_PROVIDER=midtrans` dan `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` terisi, lalu restart/rebuild frontend.
- **Status tidak berubah setelah bayar**: webhook belum masuk — cek tunnel dan URL notification di atas.
