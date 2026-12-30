# use-debounce — Catatan Library

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     DapoerDjawa — E:\UAS (frontend Next.js 16.5.3, React 19.3.1, TypeScript 5)
PAKET      use-debounce 10.1.3
DIVERIFIKASI  `use-area-search.ts` di catatan ini lolos `tsc --noEmit` (strict) di E:\HermesAgent\cache\scratch\fe-notes-probe; tanda tangan API dibaca dari `dist/*.d.ts` paket 10.1.3

Debounce menunda eksekusi sampai pengguna berhenti mengetik selama jeda tertentu. Tanpa debounce, mengetik "balikpapan" (10 huruf) memicu 10 request pencarian wilayah; dengan delay 400 ms hanya satu request terakhir yang dikirim. Di proyek ini debounce dipakai untuk pencarian wilayah (Biteship), pencarian pesanan di dashboard, dan pencarian produk di tab Katalog — bukan untuk tombol bayar atau submit form.

## 1. Instalasi

```bash
cd E:/UAS/frontend
npm i use-debounce@10.1.3
```

Ukuran < 1 KB, tanpa dependensi, mendukung SSR (aman di-import di komponen klien).

## 2. API

### `useDebounce(value, delay, options?)`

```ts
const [debouncedValue, controls] = useDebounce(query, 400);
```

- Mengembalikan tuple `[nilaiTertunda, kontrol]`.
- Nilai awal dikembalikan **segera** pada render pertama (tidak menunggu delay).
- `controls` bertipe `DebouncedState` dan punya `cancel()`, `flush()`, `isPending()`.
- Perbandingan nilai memakai shallow equality; objek baru `{}` tiap render selalu memicu timer — untuk objek pakai `useDebouncedCallback` atau `equalityFn`.

Opsi `useDebounce`: `maxWait`, `leading`, `trailing`, `equalityFn`.

### `useDebouncedCallback(func, delay, options?)`

```ts
const debouncedSearch = useDebouncedCallback((q: string) => fetchResults(q), 400, {
  maxWait: 2000,
  leading: false,
  trailing: true,
});
```

- Mengembalikan fungsi yang punya `.cancel()`, `.flush()`, `.isPending()`.
- `maxWait`: batas atas penundaan — walau pengguna terus mengetik, fungsi tetap dipanggil setelah `maxWait` ms.
- `leading: true`: panggil sekali di awal, lalu tunda sisanya; `trailing` (bawaan `true`): panggil di akhir jeda.
- `flushOnExit`: jalankan panggilan tertunda saat komponen unmount/halaman ditutup.
- Callback terbaru selalu disimpan di ref internal (`v.current = e` di `dist/index.js`), jadi tidak ada stale closure — fungsi yang dipanggil selalu versi render terakhir.

### `useThrottledCallback(func, delay, options?)`

Eksekusi paling banyak sekali per interval (bukan menunggu diam). Dipakai untuk event yang rapat dan kontinu seperti scroll.

## 3. Resep 1: pencarian wilayah (terverifikasi)

Dipakai di form alamat dan form checkout: ketik nama kecamatan/kota, tunggu 400 ms, minimal 3 karakter, request lama dibatalkan.

```ts
// src/hooks/use-area-search.ts
"use client";

import { useEffect, useState } from "react";
import { useDebounce } from "use-debounce";
import { searchAreas, type Area, getApiErrorMessage } from "@/lib/api-client";

export function useAreaSearch(query: string, delay = 400) {
  const [debouncedQuery] = useDebounce(query.trim(), delay);
  const [areas, setAreas] = useState<Area[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (debouncedQuery.length < 3) {
      setAreas([]);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    searchAreas(debouncedQuery, controller.signal)
      .then((result) => setAreas(result))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(getApiErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [debouncedQuery]);

  return { areas, isLoading, error };
}
```

Pemakaian di komponen (combobox alamat):

```tsx
const [query, setQuery] = useState("");
const { areas, isLoading, error } = useAreaSearch(query);

<Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari kecamatan atau kota" />
{isLoading && <Spinner />}
{error && <p className="text-destructive">{error}</p>}
{areas.map((area) => (
  <button key={area.id} type="button" onClick={() => pilihArea(area)}>
    {area.label}
  </button>
))}
```

Kenapa `AbortController` tetap perlu walau sudah debounce: pengguna bisa berhenti mengetik, request pertama berangkat, lalu mengetik lagi sebelum respons pertama tiba. Tanpa abort, respons lama bisa datang belakangan dan menimpa hasil baru (race condition). Saat abort, `signal.aborted` bernilai `true` sehingga `setError` dan `setIsLoading(false)` dilewati.

## 4. Resep 2: pencarian pesanan di dashboard

Tab Pesanan punya filter status + kotak cari. Nilai yang dipakai untuk query adalah nilai ter-debounce, dan `useEffect` hanya berjalan saat nilai itu atau filter berubah.

```tsx
"use client";

import { useEffect, useState } from "react";
import { useDebounce } from "use-debounce";
import { api } from "@/lib/api-client";

export function OrderSearch({ status }: { status: string }) {
  const [q, setQ] = useState("");
  const [debouncedQ] = useDebounce(q.trim(), 400);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .get<Order[]>("/admin/orders", { params: { status, q: debouncedQ, page: 1 } })
      .then(({ data }) => {
        if (!cancelled) setOrders(data);
      })
      .catch(() => {
        if (!cancelled) setOrders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQ, status]);

  return <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari invoice atau nama" />;
}
```

- Parameter `q` kosong saat pengguna menghapus isian → request tanpa filter (normal).
- Jangan reset `page` di dalam `useEffect`; lakukan di handler saat `q` berubah agar tidak dua kali request.
- Untuk pencarian yang dipicu tombol "Cari" (bukan ketikan), tidak perlu debounce — panggil langsung di handler submit. `useDebouncedCallback` hanya relevan kalau pencarian memang berjalan saat pengguna mengetik.

## 5. Resep 3: tombol "kembali ke atas" (throttle, bukan debounce)

UI Design menyebut tombol kembali ke atas di beranda. Event scroll terjadi puluhan kali per detik; yang diinginkan adalah pembaruan berkala, bukan menunggu berhenti.

```tsx
"use client";

import { useThrottledCallback } from "use-debounce";
import { useEffect, useState } from "react";

export function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  const onScroll = useThrottledCallback(() => {
    setVisible(window.scrollY > 400);
  }, 150);

  useEffect(() => {
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [onScroll]);

  if (!visible) return null;
  return (
    <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
      Kembali ke atas
    </button>
  );
}
```

`useThrottledCallback` menerima opsi yang sama dengan `useDebouncedCallback` kecuali `maxWait`.

## 6. Kapan debounce, kapan tidak

| Situasi | Teknik | Alasan |
|---|---|---|
| Ketik lalu cari wilayah/produk/pesanan | `useDebounce` nilai + `useEffect` | hemat request, hasil mengikuti ketikan terakhir |
| Aksi yang harus jalan walau pengguna terus mengetik | `useDebouncedCallback` + `maxWait` | batas atas penundaan |
| Scroll, resize, posisi mouse | `useThrottledCallback` | kejadian kontinu, butuh pembaruan berkala |
| Submit form, "Bayar Sekarang", "Buat Pesanan", "Batalkan" | **tanpa debounce** | aksi sekali jalan; cukup `disabled={isSubmitting}` |
| Kirim ulang OTP (cooldown 60 detik) | timer countdown (`setInterval`/`setTimeout`), bukan debounce | aturan bisnis PRD-001, bukan soal mengetik |
| Validasi promo di keranjang | saat klik "Terapkan" | PRD: validasi terjadi saat cek keranjang dan saat pembuatan pesanan |
| Autosave draf isian | `useDebouncedCallback` + `flushOnExit` | simpan saat berhenti mengetik, paksa simpan saat keluar |

React 19 punya `useDeferredValue` untuk menunda render komponen berat (mis. daftar panjang) — itu bukan pengganti debounce untuk request; `useDeferredValue` tidak membatalkan atau menunda pemanggilan API secara deterministik.

## 7. Nilai delay yang dipakai

| Konteks | Delay | Alasan |
|---|---|---|
| Pencarian wilayah Biteship (butuh ≥3 karakter) | 400 ms | pengguna kota besar mengetik cepat; 400 menekan request ke ~1 per pencarian |
| Pencarian pesanan/produk dashboard | 300-400 ms | tabel lokal, respons cepat |
| `maxWait` pencarian | 2000 ms | pengguna yang mengetik tanpa henti tetap melihat hasil |
| Throttle scroll (tombol ke atas) | 100-150 ms | cukup mulus, tidak membanjiri render |

Rate limit backend (PRD bagian 11): rekomendasi bundling 30 permintaan/60 detik, FP-Growth 3/60 detik, umum 300/60 detik per alamat. Debounce mengurangi tekanan, tetapi bukan pengganti penanganan 429 di UI (nonaktifkan tombol, tampil pesan "Coba lagi sebentar").

## 8. Kesalahan yang sering terjadi

1. **Tanpa syarat panjang minimum** — query `"b"` memicu request untuk semua wilayah. Cek `debouncedQuery.length < 3` sebelum memanggil API (contoh di §3).
2. **Tanpa `AbortController`** — respons lama menimpa hasil baru; hasil pencarian terlihat "acak". Abort di cleanup effect.
3. **Menampilkan error dari request yang dibatalkan** — `axios` melempar `CanceledError`; cek `controller.signal.aborted` (atau `axios.isCancel`) sebelum `setError`. Kalau tidak, pengguna melihat pesan gagal padahal wajar.
4. **Memakai array/objek sebagai nilai `useDebounce` tanpa `equalityFn`** — referensi baru tiap render memicu timer terus. Debounce string atau pakai `useDebouncedCallback`.
5. **`useDebouncedCallback` dipanggil langsung di render** — hook harus dipanggil di top level komponen; fungsi hasilnya dipanggil di handler/effect.
6. **Debounce pada tombol submit** — klik ganda tetap harus dicegah dengan `disabled={form.formState.isSubmitting}`, bukan debounce. Debounce malah membuat klik pertama terasa tidak responsif.
7. **Mengandalkan debounce untuk mengamankan data** — debounce hanya mengurangi request; validasi dan otorisasi tetap di server.
8. **`useEffect` tidak memasukkan `debouncedQuery` ke dependency** — hasil tidak pernah diperbarui; atau sebaliknya, memasukkan `query` (nilai mentah) membuat debounce tidak berguna.
9. **Loading berkedip** — `setIsLoading(true)` di setiap perubahan `debouncedQuery` wajar; kalau mengganggu, tampilkan spinner hanya bila `isPending()` atau setelah 150 ms.
10. **Strict Mode (dev) menjalankan effect dua kali** — di React 19 dev, effect berjalan mount → unmount → mount; abort di cleanup membuat request ganda tidak berbahaya, jangan dianggap bug.
11. **Lupa `trailing`/`leading`** — `useDebouncedCallback` dengan `leading: true, trailing: false` hanya memanggil sekali di awal; kalau ingin hasil akhir, biarkan `trailing` tetap `true`.
12. **Debounce untuk cooldown OTP** — timer 60 detik dihitung dari waktu kirim terakhir, bukan dari berhentinya ketikan; pakai `setInterval`/`setTimeout` biasa.

## 9. Checklist

- [ ] `use-debounce@10.1.3` terpasang.
- [ ] Pencarian memakai `useDebounce` + syarat panjang minimum + `AbortSignal`.
- [ ] Error dari request yang di-abort tidak ditampilkan.
- [ ] `useEffect` bergantung pada nilai ter-debounce, bukan nilai mentah.
- [ ] Scroll/tombol ke atas memakai `useThrottledCallback`.
- [ ] Tidak ada debounce pada tombol submit/bayar/OTP.
- [ ] Delay dan `maxWait` tercatat (tabel §7) dan konsisten antarhalaman.

## 10. Referensi

- Repo & README: https://github.com/xnimorz/use-debounce
- npm: https://www.npmjs.com/package/use-debounce
- `useDeferredValue` React 19: https://react.dev/reference/react/useDeferredValue
