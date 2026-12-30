# Zod — Catatan Library

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     DapoerDjawa — E:\UAS (frontend Next.js 16.5.3, React 19.3.1, TypeScript 5)
PAKET      zod 4.6.7
DIVERIFIKASI  Snippet di file ini lolos `tsc --noEmit` (strict) dan uji runtime Node 24.14.1 di E:\HermesAgent\cache\scratch\fe-notes-probe

Zod adalah library validasi berbasis TypeScript: satu skema dipakai untuk memvalidasi data saat runtime sekaligus menghasilkan tipe statis lewat `z.infer`. Di proyek ini Zod menjadi sumber tunggal aturan form di sisi klien (mis. nama 2-100 karakter, email wajib @gmail.com, kode promo hanya huruf kapital/angka/garis bawah), sementara backend NestJS tetap memvalidasi ulang dengan `ValidationPipe` — keduanya harus sepakat.

## 1. Instalasi

```bash
cd E:/UAS/frontend
npm i zod@4.6.7 react-hook-form@7.94.0 @hookform/resolvers@7.0.36
```

`@hookform/resolvers` versi 7 dibutuhkan agar `zodResolver` paham skema Zod 4. Jangan pasang `@hookform/resolvers` v3/v4 dengan Zod 4.

## 2. Konsep inti

Skema Zod itu tiga hal sekaligus: tipe (apa yang sah), validasi (kapan ditolak), dan transformasi (apa yang keluar setelah dibersihkan). Contoh:

```ts
import * as z from "zod";

const schema = z.object({
  nama: z.string().trim().min(2, "Nama minimal 2 karakter").max(100),
});
```

Urutan method penting: `.trim()` lalu `.min()` memeriksa panjang setelah spasi dipangkas. Kalau `.min()` dulu baru `.trim()`, `"  a  "` lolos validasi lalu dikirim sebagai `a` — bug klasik.

| Method | Hasil | Kapan dipakai |
|---|---|---|
| `.parse(data)` | kembalikan data bersih; **lempar** `ZodError` bila gagal | data yang sudah pasti, di server/aksi |
| `.safeParse(data)` | `{ success: true, data }` atau `{ success: false, error }` | input pengguna, form, API eksternal |
| `z.infer<typeof S>` | tipe **output** setelah transform | tipe payload yang dikirim ke API |
| `z.input<typeof S>` | tipe **input** sebelum transform/default | tipe nilai form (`useForm<...>`) |
| `z.output<typeof S>` | sama dengan `z.infer` | alias eksplisit untuk `z.output` |

Catatan Zod 4: `z.string().email()` masih ada tetapi sudah deprecated; gunakan `z.email()`. `z.record()` wajib dua argumen: `z.record(z.string(), z.number())`. Opsi pesan error sekarang `error`, bukan `message`/`invalid_type_error`/`required_error` — walau shorthand posisi kedua (`z.string().min(2, "pesan")`) tetap jalan.

## 3. Cheatsheet API Zod 4 yang dipakai proyek

| Kebutuhan | Kode |
|---|---|
| Teks wajib | `z.string().trim().min(1, "Wajib diisi")` |
| Batas panjang | `.max(100, "Nama maksimal 100 karakter")` |
| Email | `z.email()` atau `z.email({ pattern: /^[^\s@]+@gmail\.com$/i, error: "..." })` |
| Angka dari input HTML | `z.coerce.number<number>().int().min(1)` |
| Pilihan tetap | `z.enum(["nominal", "persentase"])` |
| Tanggal ISO | `z.iso.date("Format YYYY-MM-DD")` |
| Boolean | `z.boolean().default(true)` |
| Array | `z.array(itemSchema).min(1, "Minimal satu item")` |
| Field opsional | `.optional()` (undefined boleh) |
| Nilai bawaan | `.default(nilai)` |
| Nullable | `.nullable()` (null boleh) |
| Aturan lintas field | `.refine()` / `.superRefine()` |
| Transformasi | `.transform()` |
| Metadata (untuk error map) | `.meta({ title: "Kode Promo" })` |
| Angka bulat | `.int()` |
| Pola | `.regex(/^\d{6}$/, "OTP harus 6 digit angka")` |

## 4. Locale Indonesia

Pesan bawaan Zod berbahasa Inggris. Zod 4 menyediakan locale `id`:

```ts
// src/lib/zod-config.ts
import * as z from "zod";
import { id } from "zod/locales";

z.config(id());
```

Hasil yang sudah diverifikasi di runtime:

```
z.object({ nama: z.string().min(2) }).safeParse({ nama: "a" })
→ "Terlalu kecil: diharapkan string memiliki >=2 karakter"
```

Pasang sekali, lalu **impor modul ini di setiap file validasi** (atau di provider client) supaya konfigurasi ikut ke bundle browser — mengimpornya hanya di `layout.tsx` (Server Component) tidak menjamin bundle klien ikut terkonfigurasi:

```ts
// src/lib/validations/auth.ts
import "@/lib/zod-config";
import * as z from "zod";
```

Semua pesan kustom di proyek tetap ditulis manual dalam Bahasa Indonesia; locale hanya jaring pengaman untuk kasus yang lupa diberi pesan.

## 5. Skema proyek DapoerDjawa

Aturan berikut diambil dari PRD (PRD-001, PRD-004, PRD-013, PRD-016, PRD-020) dan ERD. Simpan di `src/lib/validations/`.

### 5.1 Email @gmail.com

```ts
export const emailGmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ pattern: /^[^\s@]+@gmail\.com$/i, error: "Email wajib menggunakan @gmail.com" }));
```

Kenapa `.pipe()`: `z.email()` memvalidasi bentuk email umum saja; `pattern` membatasi domain, tetapi `z.string().trim()` perlu dioper ke `z.email()` agar hasil bersih (huruf kecil, tanpa spasi) yang keluar. Hasil uji:

| Input | Hasil |
|---|---|
| `Budi@gmail.com` | lolos → `budi@gmail.com` |
| `  budi@GMAIL.COM ` | lolos → `budi@gmail.com` |
| `budi@yahoo.com` | ditolak — "Email wajib menggunakan @gmail.com" |
| `budi@gmail.co.id` | ditolak |
| `budi@gmail.com.evil.com` | ditolak |

### 5.2 Registrasi dan login

```ts
export const registerSchema = z.object({
  nama: z.string().trim().min(2, "Nama minimal 2 karakter").max(100, "Nama maksimal 100 karakter"),
  email: emailGmail,
  password: z.string().min(8, "Password minimal 8 karakter"),
});

export const loginSchema = z.object({
  email: emailGmail,
  password: z.string().min(1, "Password wajib diisi"),
});

export const otpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, "OTP harus 6 digit angka"),
});
```

Sesuai PRD-001: nama maks 100, password min 8, OTP 6 digit. Jangan menambah aturan yang tidak ada di PRD (mis. wajib huruf besar/simbol) — backend akan menerima password yang ditolak frontend, atau sebaliknya pengguna ditolak tanpa alasan di PRD.

### 5.3 Konfirmasi password (ubah/reset password)

```ts
export const updatePasswordSchema = z
  .object({
    password: z.string().min(8, "Password minimal 8 karakter"),
    konfirmasi: z.string().min(1, "Konfirmasi password wajib diisi"),
  })
  .superRefine((val, ctx) => {
    if (val.password !== val.konfirmasi) {
      ctx.addIssue({
        code: "custom",
        path: ["konfirmasi"],
        message: "Konfirmasi password tidak sama",
      });
    }
  });
```

Pakai `.superRefine()` (bukan `.refine()`) kalau perlu menentukan `path` error agar pesan menempel di field yang benar. Keduanya berjalan setelah aturan field selesai; kalau field `konfirmasi` kosong, akan ada dua issue (min 1 + tidak sama) — wajar, UI menampilkan yang pertama.

### 5.4 Buku alamat (PRD-004)

```ts
export const addressSchema = z.object({
  label: z.string().trim().max(50).default("Rumah"),
  recipientName: z.string().trim().min(2, "Nama penerima minimal 2 karakter").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^(\+62|62|0)8\d{7,12}$/, "Nomor HP tidak valid (contoh 081234567890)"),
  street: z.string().trim().min(10, "Alamat minimal 10 karakter").max(500, "Alamat maksimal 500 karakter"),
  postalCode: z.string().trim().regex(/^\d{5}$/, "Kode pos harus 5 digit"),
  destinationId: z.string().min(1, "Pilih area tujuan dari pencarian wilayah"),
  destinationLabel: z.string().optional(),
  isDefault: z.boolean().default(false),
});
```

Regex HP mengikuti PRD: awalan `+62`/`62`/`0`, diikuti 8-13 angka dimulai dari 8. `destinationId` berasal dari hasil pencarian wilayah (Biteship/mock) — validasi keberadaannya di server, bukan di Zod.

### 5.5 Form promo (PRD-020)

```ts
export const promoFormSchema = z
  .object({
    kode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_]{3,50}$/, "Kode hanya huruf kapital, angka, garis bawah (3-50 karakter)"),
    tipe: z.enum(["nominal", "persentase"]),
    nilai: z.coerce.number<number>().int().min(1, "Nilai diskon minimal 1").max(999_999_999),
    maksimalDiskon: z.coerce.number<number>().int().min(1).max(999_999_999).optional(),
    minimalBelanja: z.coerce.number<number>().int().min(0).default(0),
    tanggalMulai: z.iso.date("Format tanggal YYYY-MM-DD"),
    tanggalBerakhir: z.iso.date("Format tanggal YYYY-MM-DD"),
    aktif: z.boolean().default(true),
  })
  .refine((v) => v.tanggalBerakhir >= v.tanggalMulai, {
    message: "Tanggal berakhir harus sama atau setelah tanggal mulai",
    path: ["tanggalBerakhir"],
  });
```

`z.iso.date()` menolak tanggal mustahil seperti `2026-02-30` (terverifikasi). Perbandingan string `YYYY-MM-DD` aman karena urutannya leksikografis.

### 5.6 Produk + varian (PRD-016)

```ts
export const productFormSchema = z
  .object({
    nama: z.string().trim().min(3, "Nama produk minimal 3 karakter").max(120),
    deskripsi: z.string().trim().max(5000).optional(),
    varian: z
      .array(
        z.object({
          ukuran: z.string().trim().min(1, "Ukuran wajib diisi").max(50),
          harga: z.coerce.number<number>().int().min(1, "Harga minimal 1").max(999_999_999),
          stok: z.coerce.number<number>().int().min(0, "Stok tidak boleh negatif"),
          berat: z.coerce.number<number>().min(1, "Berat dalam gram, minimal 1"),
          tinggi: z.coerce.number<number>().min(0.1, "Tinggi dalam cm"),
          diameter: z.coerce.number<number>().min(0.1, "Diameter dalam cm"),
        }),
      )
      .min(1, "Minimal satu varian"),
  })
  .superRefine((val, ctx) => {
    const seen = new Map<string, number>();
    val.varian.forEach((v, i) => {
      const key = v.ukuran.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["varian", i, "ukuran"],
          message: "Ukuran varian tidak boleh sama dalam satu produk",
        });
      } else {
        seen.set(key, i);
      }
    });
  });
```

Keunikan nama produk (antar produk) dan slug adalah pemeriksaan server — Zod di klien tidak bisa tahu data yang sudah ada. Keunikan ukuran per produk cukup dicek di klien karena datanya ada di form (PRD: tanpa membedakan huruf besar/kecil).

### 5.7 Ulasan (PRD-013)

```ts
export const reviewSchema = z.object({
  rating: z.coerce.number<number>().int().min(1, "Pilih rating 1-5").max(5, "Rating maksimal 5"),
  komentar: z.string().trim().min(3, "Komentar minimal 3 karakter").max(1000, "Komentar maksimal 1000 karakter"),
});
```

## 6. Tipe input vs output (penting untuk React Hook Form)

Kalau skema punya `.default()`, `.transform()`, atau `z.coerce`, tipe input dan output berbeda:

```ts
export type PromoFormInput = z.input<typeof promoFormSchema>;   // nilai yang dipegang form
export type PromoFormOutput = z.output<typeof promoFormSchema>; // nilai di onSubmit
```

Di `useForm`, tulis tiga generic:

```ts
const form = useForm<PromoFormInput, unknown, PromoFormOutput>({
  resolver: zodResolver(promoFormSchema),
  defaultValues: { kode: "", tipe: "nominal", nilai: 1, tanggalMulai: "", tanggalBerakhir: "" },
});
```

Kalau hanya memberikan satu generic (`useForm<PromoFormOutput>`), TypeScript mengeluh tipe `Resolver` tidak cocok: `zodResolver` menyimpulkan bentuk **input** (field `minimalBelanja?` dan `aktif?` opsional karena punya `.default()`), sementara generic memaksa bentuk **output** yang mewajibkan keduanya. Sudah diverifikasi: pola tiga generic kompilasi bersih; satu generic juga bersih khusus untuk skema tanpa default/transform (mis. `loginSchema`).

## 7. `z.coerce.number()` — baca ini sebelum memakainya

`z.coerce.number()` mengubah `"12"` jadi `12`, tetapi:

1. Tipe input-nya `unknown`, sehingga `field.value` dari `Controller` bertipe `unknown` dan `<Input {...field}>` gagal kompilasi (`Type 'unknown' is not assignable to type 'string | number | ...'`). **Perbaikan: `z.coerce.number<number>()`** — input diklaim `number`, output `number`. Ini yang dipakai di semua contoh di atas.
2. String kosong `""` diubah jadi `0`, bukan `NaN`. Jadi `stok` dengan `.min(0)` akan menerima `""` sebagai stok 0. Kalau field wajib, pakai `.min(1)` atau validasi `""` lebih dulu.
3. `"abc"` menjadi `NaN` dan ditolak dengan pesan "Input tidak valid: diharapkan number, diterima NaN".
4. Di runtime `Controller` mengirim string dari `<input>`; Zod yang mengubahnya ke angka saat resolve. Jangan mengandalkan `typeof data.nilai === "number"` sebelum validasi.

Alternatif tanpa coerce, kalau ingin tipe input benar-benar `string`:

```ts
harga: z.string().regex(/^\d+$/, "Harga harus angka").transform(Number)
```

## 8. Menangani error

```ts
const result = schema.safeParse(input);
if (!result.success) {
  const { formErrors, fieldErrors } = z.flattenError(result.error);
  // fieldErrors: Record<string, string[] | undefined>
  console.log(z.treeifyError(result.error));   // bentuk pohon, untuk debugging
  console.log(z.prettifyError(result.error));  // string multi-baris, untuk log
}
```

Di dalam form React Hook Form, resolver sudah memetakan issue ke field; yang perlu ditangani manual hanya error dari server:

```ts
try {
  await api.post("/auth/register", values);
} catch (error) {
  form.setError("email", { type: "server", message: "Email sudah terdaftar" });
}
```

Pesan dari server NestJS (`{ statusCode, message: string | string[], error }`) dipetakan di `getApiErrorMessage()` — lihat `03-axios.md`.

## 9. Validasi dua lapis (aturan tim)

| Lapis | Tujuan | Contoh aturan |
|---|---|---|
| Klien (Zod) | umpan balik cepat, bentuk data benar | format email, panjang, rentang angka |
| Server (NestJS DTO) | kebenaran akhir, keamanan | email unik, kuota promo, stok cukup, kepemilikan data |

Yang **wajib** di server dan tidak boleh dianggap selesai oleh Zod: keunikan email/nama produk/kode promo, ketersediaan wilayah, klaim kuota, status pesanan, hak akses. PRD menyebut validasi promo terjadi dua lapis (keranjang dan pembuatan pesanan) — klien hanya menampilkan hasil, server yang memutuskan.

Untuk form yang isinya mengikuti data server (edit produk, edit alamat), jangan `parse` data server lewat skema form kalau skema punya `.transform()`; gunakan `z.input` atau petakan manual.

## 10. Kesalahan yang sering terjadi

1. **`z.email()` dianggap sudah membatasi Gmail.** Tidak — perlu `pattern` + `.pipe()` seperti di §5.1.
2. **`.trim()` setelah `.min()`.** Spasi ikut dihitung, atau lolos lalu terkirim tanpa spasi. `trim` dulu.
3. **`z.coerce.number()` di `Controller`.** Error TS pada `value: unknown`; pakai `z.coerce.number<number>()`.
4. **Field kosong jadi 0.** `""` → `0`; field wajib dengan `.min(1)` baru menolak.
5. **`.refine()` tanpa `path`.** Error menempel di root objek, `formState.errors.email` kosong, UI tidak menampilkan apa-apa. Selalu isi `path`.
6. **`default()` lalu `useForm<Output>`.** Input dan output beda; pakai tiga generic.
7. **Transformasi di jalur baca.** Skema dengan `.transform()` dipakai untuk data dari server membuat tipe meleset. Pisahkan skema form dan DTO baca.
8. **`parse` di event handler.** Melempar exception dan mematikan komponen; gunakan `safeParse` atau biarkan resolver RHF yang memanggil.
9. **Refine async untuk aturan yang butuh jaringan.** Bisa (Zod mendukung), tetapi setiap ketikan memicu request — lakukan di server atau lewat debounce; untuk proyek ini aturan jaringan cukup di server.
10. **Lupa locale.** Tanpa `z.config(id())`, pesan yang lupa dikustom muncul dalam Bahasa Inggris di UI.
11. **Skema tidak dibagi dengan backend.** Frontend dan backend bisa beda aturan; samakan angka (2-100, 8, 5 digit, 1-999.999.999) dan catat di PRD.
12. **`z.object` membuang kunci asing.** Default-nya strip (terverifikasi: `{a, b}` → `{a}`); kalau ingin menolak, pakai `z.strictObject()`.

## 11. Rencana file validasi

```
frontend/src/lib/
  zod-config.ts              # z.config(id())
  validations/
    auth.ts                  # registerSchema, loginSchema, otpSchema, updatePasswordSchema
    address.ts               # addressSchema
    promo.ts                 # promoFormSchema
    product.ts               # productFormSchema (produk + varian)
    review.ts                # reviewSchema
```

Semua tipe turunan (`RegisterInput`, `PromoFormOutput`, dst.) diekspor dari file yang sama supaya komponen form cukup mengimpor satu tempat.

## 12. Checklist

- [ ] `zod@4.6.7` + `@hookform/resolvers@7.0.36` terpasang di `frontend`.
- [ ] `z.config(z.locales.id())` aktif di bundle klien.
- [ ] Setiap skema memakai `.trim()` sebelum `.min()`, pesan kustom Bahasa Indonesia.
- [ ] Field angka form memakai `z.coerce.number<number>()`; field wajib `.min(1)`.
- [ ] Aturan lintas field memakai `path` yang benar.
- [ ] Tipe form = `z.input`, tipe kirim = `z.output`; `useForm` tiga generic bila perlu.
- [ ] Semua aturan di §5 cocok dengan PRD dan DTO backend.

## 13. Referensi

- Dokumentasi API: https://zod.dev/api
- Kustomisasi error & locale: https://zod.dev/error-customization
- Changelog Zod 4: https://zod.dev/v4/changelog
- Locale: https://zod.dev/i18n
- Resolver Zod untuk RHF: https://github.com/react-hook-form/resolvers#zod
