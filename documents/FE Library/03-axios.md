# Axios — Catatan Library

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     DapoerDjawa — E:\UAS (frontend Next.js 16.5.3, React 19.3.1, TypeScript 5)
PAKET      axios 1.23.0
DIVERIFIKASI  `src/lib/api-client.ts` dan `src/hooks/use-area-search.ts` di catatan ini lolos `tsc --noEmit` (strict) di E:\HermesAgent\cache\scratch\fe-notes-probe

Axios dipakai untuk semua panggilan HTTP dari komponen klien: login/registrasi, katalog, keranjang, checkout, pembayaran, pesanan, dashboard. Keunggulannya dibanding `fetch`: instance dengan `baseURL`, interceptor (menyisipkan token, menangani 401 satu tempat), normalisasi error, dan dukungan `AbortSignal`. Backend NestJS proyek ini menyajikan API di `http://localhost:3001/api` (global prefix `api`, CORS `credentials: true` untuk origin `http://localhost:3000`).

## 1. Instalasi

```bash
cd E:/UAS/frontend
npm i axios@1.23.0
```

## 2. Aturan main di Next.js 16 proyek ini

| Konteks | Pakai | Alasan |
|---|---|---|
| Komponen dengan `"use client"` (form, tombol, dashboard) | **axios** (`@/lib/api-client`) | interceptor, error seragam, state di klien |
| Server Component (`page.tsx` tanpa `"use client"`) | `fetch` bawaan Next | terhubung dengan cache/tag Next; axios tidak tahu cache Next |
| Route handler / server action | `fetch` atau axios | bebas; jangan bawa token pengguna ke log |

Proyek memakai `cacheComponents: true` di `next.config.ts`; jangan berharap axios ikut aturan cache Next. Untuk data publik yang di-render server (katalog, detail produk), pilih `fetch` dengan opsi cache; untuk semuanya yang butuh sesi pengguna (keranjang, pesanan, dashboard), axios di klien sudah cukup.

`NEXT_PUBLIC_API_URL` di `.env.local` sudah menunjuk `http://localhost:3001/api`. Semua variabel `NEXT_PUBLIC_*` terlihat di bundle browser — jangan pernah menaruh rahasia di situ.

## 3. Instance tunggal

Simpan di `frontend/src/lib/api-client.ts`. Ganti bertahap helper `apiFetch` yang ada di `src/lib/api.ts` (masih dipakai/ekspor `API_URL`); jangan biarkan dua jalur API tumbuh berdampingan tanpa alasan.

```ts
// src/lib/api-client.ts
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true, // sesi cookie (CORS backend: credentials true)
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});
```

- `withCredentials: true` cocok dengan `app.enableCors({ origin: corsOrigins, credentials: true })` di `backend/src/main.ts`. Tanpa ini cookie sesi lintas-port (3000 → 3001) tidak terkirim.
- `timeout: 15000` mencegah request menggantung; untuk upload foto produk (3 gambar) pertimbangkan 30-60 detik di pemanggilan (`api.post(url, form, { timeout: 60000 })`).
- Token disimpan di variabel modul (`let accessToken`) supaya tidak terbaca skrip XSS lewat `localStorage`. Konsekuensi: token hilang saat halaman di-refresh — karena itu alur refresh memakai cookie `httpOnly` (lihat §4). Kalau backend akhirnya memakai cookie `httpOnly` murni untuk access token juga, hapus `accessToken` dan bagian header `Authorization`; sisakan `withCredentials: true`.

## 4. Interceptor: token + refresh 401 (single-flight)

Skema sesi di PRD-002: access token 15 menit, refresh token bergilir (rotasi) 7 hari. Interceptor menangani dua hal: menyisipkan token dan, saat 401, memanggil refresh **sekali** untuk semua request yang gagal bersamaan.

```ts
// lanjutan src/lib/api-client.ts

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.set("Authorization", `Bearer ${accessToken}`);
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  try {
    // axios polos (bukan instance `api`) supaya tidak kena interceptor 401 lagi
    const { data } = await axios.post<{ accessToken: string }>(
      `${API_URL}/auth/refresh`,
      {},
      { withCredentials: true },
    );
    setAccessToken(data.accessToken);
    return data.accessToken;
  } catch {
    setAccessToken(null);
    return null;
  }
}

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined;
    if (!original || error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }
    original._retry = true;
    refreshPromise ??= refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
    const token = await refreshPromise;
    if (!token) return Promise.reject(error);
    return api(original);
  },
);
```

Kenapa begini:

1. `_retry` mencegah loop 401 → refresh → 401 tanpa henti. Request refresh sendiri memakai `axios.post` polos agar tidak masuk interceptor.
2. `refreshPromise ??= ...` membuat semua request yang gagal pada saat bersamaan menunggu satu promise refresh yang sama. Ini penting karena refresh token **bergilir** (sekali pakai): kalau tiga request memanggil refresh paralel, dua di antaranya akan ditolak backend dan sesi bisa dicabut.
3. `finally(() => { refreshPromise = null; })` memastikan percobaan berikutnya (setelah token baru kedaluwarsa 15 menit lagi) mulai refresh baru.
4. Kalau refresh gagal, pemanggil menerima error 401 asli; arahkan ke `/login` di komponen pemanggil (mis. `router.push("/login?next=/orders")`) atau di handler global. Jangan `window.location.href` di dalam interceptor tanpa syarat — bisa memicu redirect beruntun.

Catatan backend: endpoint `/auth/refresh` dan `/shipping/areas` di catatan ini adalah **contoh path**. Backend di `E:\UAS\backend\src` saat ini belum punya modul auth/shipping (baru `app.*`), jadi cocokkan path final dengan controller yang dibuat. Nama field respons (`accessToken`) juga ilustratif.

## 5. Normalisasi error (bentuk error NestJS)

NestJS `ValidationPipe` mengembalikan badan error seperti:

```json
{ "message": ["email harus berupa alamat email"], "error": "Bad Request", "statusCode": 400 }
```

`message` bisa string atau array. Helper ini dipakai semua form/aksi:

```ts
// lanjutan src/lib/api-client.ts

export function getApiErrorMessage(error: unknown, fallback = "Terjadi kesalahan. Coba lagi."): string {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as { message?: string | string[] } | undefined;
    if (Array.isArray(payload?.message)) return payload.message[0] ?? fallback;
    if (typeof payload?.message === "string") return payload.message;
    if (error.code === "ECONNABORTED") return "Permintaan terlalu lama. Periksa koneksi.";
    if (!error.response) return "Tidak dapat terhubung ke server. Periksa koneksi.";
  }
  return fallback;
}
```

Mapping status yang dipakai di UI:

| Status | Arti di proyek ini | Tindakan UI |
|---|---|---|
| 400 | validasi DTO gagal | tampilkan `message[0]` di field terkait |
| 401 | sesi habis / belum login | interceptor refresh; kalau gagal → halaman login |
| 403 | bukan pemilik data / bukan Owner | pesan "Anda tidak punya akses" |
| 404 | pesanan/produk tidak ada | pesan kosong yang jelas + tautan kembali |
| 409 | konflik (email terdaftar, stok berubah, kode promo duplikat) | pesan spesifik dari server |
| 429 | kena rate limit (PRD: bundling 30/60 detik, FP-Growth 3/60 detik) | tampil "Coba lagi sebentar" + nonaktifkan tombol |
| 5xx | error server / mitra (Midtrans, Biteship) | pesan umum + opsi coba lagi |

## 6. Pemakaian sehari-hari

```ts
import { api, getApiErrorMessage } from "@/lib/api-client";

// GET dengan query string
const { data: orders } = await api.get<Order[]>("/orders", {
  params: { status: "pending", page: 1, limit: 20 },
});

// POST JSON
const { data: cart } = await api.post<Cart>("/cart/items", { variantId, qty });

// PATCH / DELETE
await api.patch(`/addresses/${id}`, values);
await api.delete(`/cart/items/${itemId}`);

// Upload 3 foto varian (FormData): jangan biarkan header JSON terbawa
const form = new FormData();
fotos.forEach((file) => form.append("fotos", file));
await api.post(`/products/${productId}/variants/${variantId}/images`, form, {
  headers: { "Content-Type": "multipart/form-data" },
});
```

Soal `FormData`: mengirim `FormData` lewat instance yang punya header bawaan `Content-Type: application/json` akan salah kecuali di-override. Menulis `"Content-Type": "multipart/form-data"` (tanpa boundary) membuat axios/back-end mengisinya; di axios 1.x, menghapus header (`headers: { "Content-Type": undefined }`) juga membuat browser memasang boundary otomatis. Pilihan aman: timpa dengan `multipart/form-data`.

## 7. Pembatalan request

Untuk pencarian yang dipicu ketikan (wilayah Biteship, pencarian pesanan) selalu lampirkan `AbortSignal`; komponen membersihkan request lama saat unmount atau query berubah.

```ts
export async function searchAreas(query: string, signal?: AbortSignal): Promise<Area[]> {
  const { data } = await api.get<Area[]>("/shipping/areas", {
    params: { q: query },
    signal,
  });
  return data;
}
```

Di pemanggil:

```ts
const controller = new AbortController();
searchAreas(query, controller.signal).catch(() => {
  if (!controller.signal.aborted) setError("Gagal memuat wilayah");
});
return () => controller.abort();
```

`axios.isCancel(error)` / `error.code === "ERR_CANCELED"` menandai pembatalan; jangan tampilkan sebagai error ke pengguna. Contoh lengkap ada di `04-use-debounce.md`.

## 8. Resep proyek

| Alur | Panggilan | Catatan |
|---|---|---|
| Register | `POST /auth/register` → `POST /auth/verify-otp` | respons OTP gagal → `setError` di field OTP; kirim ulang setelah 60 detik |
| Login | `POST /auth/login` | simpan `accessToken` lewat `setAccessToken`, lalu `router.replace("/")` |
| Logout | `POST /auth/logout` | selalu `setAccessToken(null)` di `finally`, walau request gagal |
| Refresh sesi | `POST /auth/refresh` | hanya lewat interceptor; jangan dipanggil dari komponen |
| Keranjang | `GET/POST/PATCH/DELETE /cart...` | jumlah 1-999; error stok → tampilkan pesan server |
| Validasi promo | `POST /cart/promo` | jangan hitung diskon di klien; server yang menghitung |
| Checkout | `POST /orders` (draft) lalu `POST /orders/:id/finalize` | finalisasi mengembalikan total; total 0 → langsung ke status pesanan |
| Pembayaran | `POST /orders/:id/pay` → token Midtrans Snap | buka popup dengan `window.snap.pay(token)` |
| Pesanan | `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel` | tab filter status di query `status` |
| Dashboard | `GET /admin/orders?status=&q=&page=` | pagination UI 10/halaman, layanan 20 (maks 100) |
| Laporan | `GET /admin/analytics?...` | periode `bulan|tahun|semua` |

Semua path di tabel ini mengikuti penamaan PRD; sesuaikan dengan controller NestJS saat backend dibangun.

## 9. Kesalahan yang sering terjadi

1. **Memakai `api` untuk memanggil refresh** → interceptor 401 terpanggil lagi → loop. Pakai `axios.post` polos.
2. **Tidak ada `_retry`** → satu 401 memicu refresh berulang tanpa henti.
3. **Refresh paralel tanpa single-flight** → dengan refresh token bergilir, request kedua ditolak dan sesi dicabut. Pakai `refreshPromise ??=`.
4. **`error.config` bisa `undefined`** (mis. error jaringan sebelum config tersimpan) → selalu cek sebelum retry.
5. **`Content-Type: application/json` terbawa ke `FormData`** → multipart rusak; override per-request.
6. **`baseURL` diakhiri `/` dan path diawali `/`** → `.../api//orders`. Pilih satu gaya: base tanpa slash, path dengan slash awal (seperti di contoh).
7. **`withCredentials` tanpa CORS credentials** → cookie tidak terkirim dan browser menolak; backend sudah `credentials: true`, jadi frontend harus ikut.
8. **Token di `localStorage`** → rentan XSS; proyek ini menyimpan access token di memori modul, refresh lewat cookie `httpOnly`.
9. **Interceptor mengubah `response`** (mis. `response => response.data`) → tipe `AxiosResponse<T>` berbohong dan semua `const { data } = await ...` rusak. Biarkan response utuh.
10. **Error 401 ditampilkan sebagai "Terjadi kesalahan"** → cek `getApiErrorMessage` dulu sebelum fallback; 401 harus memicu alur login.
11. **`timeout` tidak diatur** → UI menggantung saat backend mati; tampilkan "Tidak dapat terhubung ke server".
12. **Menggunakan axios di Server Component lalu mengira ikut cache Next** → tidak; pakai `fetch` untuk data server.
13. **Membuat instance baru di tiap komponen** (`axios.create()` di dalam file komponen) → interceptor tidak konsisten; selalu impor instance tunggal.

## 10. Checklist

- [ ] Instance tunggal di `src/lib/api-client.ts`; `baseURL` dari `NEXT_PUBLIC_API_URL`.
- [ ] `withCredentials: true`; tidak ada token di `localStorage`.
- [ ] Interceptor request menyisipkan token; interceptor response menangani 401 dengan single-flight refresh + `_retry`.
- [ ] Refresh memakai `axios` polos dan tidak mengubah `response`.
- [ ] `getApiErrorMessage` dipakai di semua `catch`.
- [ ] Request pencarian memakai `AbortSignal` dan mengabaikan `ERR_CANCELED`.
- [ ] Upload `FormData` tidak membawa header JSON.
- [ ] Path cocok dengan controller NestJS dan prefix `/api`.

## 11. Referensi

- Dokumentasi axios: https://axios-http.com/docs/intro
- Interceptor: https://axios-http.com/docs/interceptors
- Error handling: https://axios-http.com/docs/handling_errors
- Pembatalan: https://axios-http.com/docs/cancellation
- `axios.isAxiosError`: https://axios-http.com/docs/errors
