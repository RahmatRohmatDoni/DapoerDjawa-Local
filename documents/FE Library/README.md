# Catatan Library Frontend — DapoerDjawa

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     E:\UAS — frontend Next.js 16.5.3, React 19.3.1, TypeScript 5, Tailwind CSS 4.3.3, NestJS 11 backend
STATUS     Catatan referensi (belum ada kode fitur yang ditulis di frontend; lihat § Kondisi proyek)

Folder ini berisi catatan library frontend yang dipakai untuk membangun UI DapoerDjawa: validasi skema, form, HTTP client, debounce pencarian, dan komponen UI. Semua contoh disesuaikan dengan aturan bisnis di `documents/PRD`, `documents/System Design`, `documents/UI Design`, dan `documents/ERD` — bukan contoh generik.

## Daftar isi

| File | Isi | Baca saat |
|---|---|---|
| `01-zod.md` | Skema validasi Zod 4: locale Indonesia, skema register/login/alamat/promo/produk/ulasan, `z.input` vs `z.output`, `z.coerce`, error | Menulis aturan form atau tipe payload |
| `02-react-hook-form.md` | RHF 7 + `zodResolver`: `useForm`, `Controller` + `Field` shadcn, `useFieldArray` varian produk, `setError`, state form | Membuat form apa pun |
| `03-axios.md` | Instance axios, interceptor token + refresh 401 single-flight, normalisasi error NestJS, `AbortSignal`, upload `FormData` | Memanggil API backend |
| `04-use-debounce.md` | `useDebounce`, `useDebouncedCallback`, `useThrottledCallback`: pencarian wilayah, pencarian pesanan, tombol ke atas | Membuat input pencarian / event scroll |
| `05-shadcn-preset-template.md` | shadcn CLI 4: `init`, preset (`-p nova`), template, `components.json`, token tema, daftar komponen per halaman | Menyiapkan UI kit shadcn |
| `06-tabler-icons.md` | Tabler Icons via `@tabler/icons-react` 3.62.0: props, varian filled, deep import, peta ikon per halaman, integrasi `data-icon` shadcn | Memilih dan memasang ikon UI |
| `07-tabler-illustrations.md` | Tabler Illustrations: lisensi & harga, struktur paket, `next/image` untuk SVG, varian auto-dark vs css-variables, inline React, peta empty state | Menambah ilustrasi empty state / error / 404 |

## Urutan integrasi yang disarankan

1. `05-shadcn-preset-template.md` — siapkan `components.json`, `cn`, token tema, komponen dasar (`button`, `field`, `input`, `input-otp`).
2. `01-zod.md` — tulis skema di `src/lib/validations/*` (register dulu, lalu alamat, promo, produk, ulasan).
3. `02-react-hook-form.md` — pasang form memakai `Field` + `Controller` + `zodResolver`.
4. `03-axios.md` — buat `src/lib/api-client.ts`; sambungkan submit form ke API.
5. `04-use-debounce.md` — tambahkan pencarian wilayah/pesanan yang memanggil API lewat axios.
6. `06-tabler-icons.md` lalu `07-tabler-illustrations.md` — set ikon UI (`@tabler/icons-react`) dan ilustrasi empty state/error (perlu lisensi Premium untuk SVG).

## Instalasi semua paket (satu kali)

```bash
cd E:/UAS/frontend
npm i zod@4.6.7 react-hook-form@7.94.0 @hookform/resolvers@7.0.36 axios@1.23.0 use-debounce@10.1.3 @tabler/icons-react@3.62.0
npx shadcn@latest init -b radix -p nova -y
```

Tabler Illustrations **tidak** diinstal lewat npm: itu produk berbayar (Basic gratis hanya PNG pemakaian pribadi; Premium $49 untuk SVG + komersial). Lihat `07-tabler-illustrations.md` §1 sebelum memakai asetnya.

Versi di atas adalah versi terbaru yang dicek ke npm registry pada 28 Desember 2026 (`npm view <paket> version`):

| Paket | Versi |
|---|---|
| zod | 4.6.7 |
| react-hook-form | 7.94.0 |
| @hookform/resolvers | 7.0.36 |
| axios | 1.23.0 |
| use-debounce | 10.1.3 |
| @tabler/icons-react | 3.62.0 (7056 ikon, 1376 filled) |
| shadcn (CLI) | 4.24.1 |
| sonner | 2.0.8 (ikut terpasang lewat `add sonner`) |
| lucide-react | 1.96.0 (ikut terpasang lewat `init`) |

Runtime host: Node 24.14.1, npm 11.11.0. Backend berjalan di `http://localhost:3001/api`; frontend di `http://localhost:3000`.

## Peta fitur → library

| Fitur (PRD / UI Design) | Zod | RHF | axios | debounce | shadcn |
|---|---|---|---|---|---|
| Register 2 langkah + OTP 6 digit | ✔ | ✔ | ✔ | – | `input-otp`, `field` |
| Login, lupa/reset password | ✔ | ✔ | ✔ | – | `card`, `field` |
| Profil + buku alamat | ✔ | ✔ | ✔ | ✔ (cari wilayah) | `select`/combobox, `dialog` |
| Keranjang + kode promo | ✔ | ✔ | ✔ | – | `table`, `badge` |
| Checkout (alamat, kurir, catatan) | ✔ | ✔ | ✔ | ✔ (cari wilayah) | `radio-group`, `textarea` |
| Pembayaran Midtrans Snap | – | – | ✔ | – | `dialog`, `alert` |
| Riwayat & status pesanan | ✔ (form batal) | ✔ | ✔ | – | `tabs`, `dialog` |
| Ulasan + rating | ✔ | ✔ | ✔ | – | `avatar`, `textarea` |
| Dashboard Owner: KPI, grafik, FP-Growth | – | ✔ (parameter) | ✔ | ✔ (cari pesanan) | `chart`, `accordion`, `tabs` |
| Kelola produk + varian + 3 foto | ✔ | ✔ (`useFieldArray`) | ✔ (`FormData`) | – | `field`, `dialog` |
| Kelola promo, banner, admin | ✔ | ✔ | ✔ | – | `switch`, `select` |
| Log aktivitas | – | – | ✔ | ✔ (filter/cari) | `table`, `pagination` |

## Ikon & ilustrasi (Tabler)

- **Ikon UI** — `@tabler/icons-react` 3.62.0 (MIT, 7056 ikon, 1376 filled). Bisa dipakai berdampingan dengan `lucide-react` yang ikut dipasang shadcn, tapi pilih satu untuk ikon UI setara. Props, varian filled, deep import, `data-icon` shadcn, dan peta ikon per halaman ada di `06-tabler-icons.md`.
- **Ilustrasi** — Tabler Illustrations (154 ilustrasi, SVG 4:3). Bukan paket npm dan bukan MIT: Basic gratis hanya PNG pemakaian pribadi, Premium $49 untuk SVG + komersial; aset tidak boleh di-commit ke repo publik. Pemakaian di Next 16 (`next/image` otomatis unoptimized untuk `.svg`), varian auto-dark vs css-variables, dan peta empty state ada di `07-tabler-illustrations.md`.

## Kondisi proyek saat catatan ini dibuat

- `frontend/src/app/page.tsx` masih halaman bawaan `create-next-app`; `layout.tsx` memakai font Geist dengan variable `--font-geist-sans`/`--font-geist-mono`.
- `frontend/src/lib/api.ts` berisi `API_URL` + `apiFetch<T>()` berbasis `fetch` (belum memakai credentials); arahkan ke `src/lib/api-client.ts` versi axios di `03-axios.md`.
- `frontend/package.json` belum memuat zod/RHF/axios/use-debounce/shadcn/@tabler/icons-react; folder `documents/FE Library` ini adalah referensi sebelum implementasi.
- `frontend/public/` masih berisi aset bawaan `create-next-app` (file.svg, globe.svg, next.svg, vercel.svg, window.svg); belum ada folder ilustrasi.
- Backend `E:\UAS\backend\src` baru berisi `app.module.ts`, `app.controller.ts`, `app.service.ts`, `app.config.ts`, `main.ts` (belum ada modul auth/order/produk). Path endpoint di catatan axios bersifat contoh dan harus dicocokkan saat controller dibuat.
- Aturan backend yang relevan untuk frontend sudah ada: prefix global `api`, `ValidationPipe({ whitelist: true, transform: true })`, CORS `http://localhost:3000` dengan `credentials: true`.
- `next.config.ts` mengaktifkan `cacheComponents: true` dan `partialPrefetching: true`.

## Konvensi folder yang dituju

```
frontend/src/
  app/                      # route Next.js (30 halaman, UI Design)
  components/
    ui/                     # komponen shadcn hasil CLI (jangan diedit manual tanpa diff)
    forms/                  # form per fitur: register-form.tsx, address-form.tsx, ...
    illustrations/          # komponen SVG inline (konversi svg-css-variables Tabler)
  hooks/                    # use-area-search.ts, use-order-search.ts
  lib/
    api-client.ts           # instance axios + interceptor + getApiErrorMessage
    utils.ts                # cn (dibuat shadcn)
    zod-config.ts           # z.config(id())
    validations/            # skema Zod per domain
```

## Catatan verifikasi

- Snippet inti di `01`-`04` (skema Zod, `RegisterForm`, `PromoForm`, `ProductForm`, `api-client.ts`, `use-area-search.ts`) lolos `tsc --noEmit` strict (React 19, zod 4.6.7, RHF 7.94.0, resolvers 7.0.36, axios 1.23.0, use-debounce 10.1.3) di proyek uji `E:\HermesAgent\cache\scratch\fe-notes-probe`.
- Output runtime Zod (locale `id`, email Gmail, coerce, `flattenError`) dicek langsung dengan Node 24.14.1 di folder uji yang sama.
- Perilaku shadcn CLI (daftar preset, isi `components.json`, dependensi yang dipasang, output `info`/`preset decode`) dicek dengan menjalankan CLI 4.24.1 di proyek uji Next 16.5.3 + Tailwind 4 (`E:\HermesAgent\cache\scratch\shadcn-probe`).
- `@tabler/icons-react` 3.62.0 dicek dengan `renderToStaticMarkup` (markup default, props `size`/`stroke`/`color`/`title`, `data-icon`, deep import `icons/IconHeart`); jumlah 7056 komponen dan 1376 varian Filled dihitung dari `dist/tabler-icons-react.d.ts`; nama ikon di `06-tabler-icons.md` §5 dicek satu per satu ke file yang sama.
- Tabler Illustrations **tidak** diunduh (berbayar): isi `07-tabler-illustrations.md` bersumber dari docs.tabler.io (contents, customization, license) dan daftar 154 nama dari tabler.io/illustrations.md, keduanya diakses 28 Des 2026. Aturan `next/image` untuk `.svg` dibaca dari `node_modules/next/dist/docs/app/api-reference/components/image.md` (Next 16.5.3). Komponen inline di §6 lolos `tsc`; artwork aslinya belum pernah dirender.
- Yang belum dicek: pemanggilan API nyata ke backend (backend belum punya modul), tampilan komponen di browser, dan integrasi Midtrans Snap.

## Referensi utama

- Zod: https://zod.dev
- React Hook Form: https://react-hook-form.com
- Axios: https://axios-http.com
- use-debounce: https://github.com/xnimorz/use-debounce
- shadcn/ui: https://ui.shadcn.com/docs
- Tabler Icons: https://tabler.io/icons (paket React: https://docs.tabler.io/icons/libraries/react)
- Tabler Illustrations: https://tabler.io/illustrations (docs: https://docs.tabler.io/illustrations)
