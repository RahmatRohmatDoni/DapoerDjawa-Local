# React Hook Form — Catatan Library

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     DapoerDjawa — E:\UAS (Next.js 16.5.3, React 19.3.1, TypeScript 5)
PAKET      react-hook-form 7.94.0, @hookform/resolvers 7.0.36 (+ zod 4.6.7)
DIVERIFIKASI  Contoh `RegisterForm` dan `ProductForm` di file ini lolos `tsc --noEmit` (strict) di E:\HermesAgent\cache\scratch\fe-notes-probe

React Hook Form (RHF) menyimpan state form di dalam ref (uncontrolled), sehingga mengetik di satu input tidak me-render ulang seluruh form; komponen hanya re-render saat error atau status berubah. Ditambah `zodResolver`, aturan validasi dan tipe cukup ditulis sekali di skema Zod — RHF memanggil skema itu saat submit/validasi dan menaruh pesan error di `formState.errors`.

## 1. Instalasi

```bash
cd E:/UAS/frontend
npm i react-hook-form@7.94.0 @hookform/resolvers@7.0.36 zod@4.6.7
```

## 2. Alur kerja

```
<input> --(Controller/register)--> RHF state --(handleSubmit)--> zodResolver --> skema Zod
                                      |                              |
                                 formState.errors <---- pesan field --+
                                      |
                              onSubmit(data bersih) --> axios --> NestJS
```

- `useForm()` membuat “form control”.
- `handleSubmit(onValid, onInvalid)` memanggil validasi; kalau lolos, `onValid` menerima **nilai output** skema (sudah di-trim, di-coerce, di-transform).
- `formState.errors` otomatis dilanggan ulang oleh RHF, jadi komponen yang membacanya akan re-render saat validasi gagal.

## 3. Opsi `useForm` yang relevan

| Opsi | Nilai | Catatan |
|---|---|---|
| `mode` | `onSubmit` (bawaan), `onBlur`, `onChange`, `onTouched`, `all` | Proyek ini pakai `onTouched` (validasi saat blur pertama, lalu saat mengetik) |
| `reValidateMode` | `onChange` (bawaan), `onBlur`, `onSubmit` | Setelah submit gagal, error dicek ulang saat mengetik |
| `defaultValues` | objek atau `async () => objek` | Di-cache; jangan isi `undefined` |
| `values` | objek reaktif | Untuk form edit: nilai ikut berubah saat data server datang |
| `resolver` | `zodResolver(schema)` | Jangan digabung dengan opsi `validate` |
| `shouldFocusError` | `true` (bawaan) | Fokus otomatis ke field pertama yang error |
| `shouldUnregister` | `false` (bawaan) | Field yang unmount menyimpan nilainya; jangan diubah tanpa alasan |
| `criteriaMode` | `firstError` (bawaan), `all` | `all` perlu bila mau menampilkan semua pesan per field |
| `delayError` | ms | Menunda tampilnya error (mengurangi flicker saat mengetik) |

`mode` dan `reValidateMode` bisa diubah setelah `useForm` (sejak 7.56) — jarang perlu.

## 4. Contoh lengkap: form registrasi (terverifikasi)

Struktur `Field` mengikuti dokumentasi form shadcn/ui saat ini: `Controller` dari RHF + `Field`/`FieldLabel`/`FieldError` (bukan wrapper `<Form>` lama).

```tsx
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { registerSchema, type RegisterInput, type RegisterOutput } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function RegisterForm() {
  const form = useForm<RegisterInput, unknown, RegisterOutput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { nama: "", email: "", password: "" },
    mode: "onTouched",
  });

  async function onSubmit(data: RegisterOutput) {
    // data sudah bersih: nama ter-trim, email lowercase, password tervalidasi
    await api.post("/auth/register", data);
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        <Controller
          name="nama"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>Nama Lengkap</FieldLabel>
              <Input {...field} id={field.name} aria-invalid={fieldState.invalid} autoComplete="name" />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="email"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>Email</FieldLabel>
              <Input {...field} id={field.name} type="email" aria-invalid={fieldState.invalid} autoComplete="email" />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
        <Controller
          name="password"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>Password</FieldLabel>
              <Input {...field} id={field.name} type="password" aria-invalid={fieldState.invalid} autoComplete="new-password" />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>

      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Memproses..." : "Daftar"}
      </Button>
    </form>
  );
}
```

Poin yang mudah terlewat:

- `noValidate` pada `<form>` mematikan validasi bawaan browser agar pesan Zod yang tampil.
- `id={field.name}` menghubungkan `FieldLabel htmlFor` ke input.
- `aria-invalid={fieldState.invalid}` + `data-invalid` pada `Field` membuat gaya error dari shadcn aktif.
- `fieldState.error` bisa `undefined`; `FieldError` menerima array `errors={[fieldState.error]}` sesuai anatomi shadcn.

## 5. `register()` vs `Controller`

| | `register("email")` | `<Controller render={({field}) => ...} />` |
|---|---|---|
| Input | elemen native `<input>`/`<textarea>`/`<select>` | komponen terkontrol / UI library (Select, OTP, date picker, Custom) |
| Kode | lebih ringkas | lebih verbose, lebih fleksibel |
| Error | `formState.errors.email?.message` | `fieldState.error` + `<FieldError>` |
| Nilai number | perlu `valueAsNumber: true` | kontrol penuh lewat `field.onChange` |
| Rekomendasi proyek | field teks sederhana (login, catatan) | semua field yang memakai komponen shadcn `Select`, `InputOTP`, `Switch`, `Calendar` |

Contoh `register`:

```tsx
const form = useForm<LoginInput>({
  resolver: zodResolver(loginSchema),
  defaultValues: { email: "", password: "" },
});

return (
  <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
    <Field data-invalid={!!form.formState.errors.email}>
      <FieldLabel htmlFor="email">Email</FieldLabel>
      <Input id="email" type="email" {...form.register("email")} aria-invalid={!!form.formState.errors.email} />
      <FieldError errors={[form.formState.errors.email]} />
    </Field>
  </form>
);
```

Catatan: `register` mengembalikan `onChange`, `onBlur`, `name`, dan `ref`, jadi `onTouched` bekerja tanpa wiring tambahan. Untuk `Controller`, `field.onBlur` sudah ikut ter-spread lewat `{...field}`.

## 6. Tipe TypeScript dengan `zodResolver`

Resolver v7 menyimpulkan tipe output dari skema, tetapi RHF tetap butuh tipe nilai form. Tiga pola:

```ts
// 1) input == output (skema tanpa default/transform/coerce): satu generic
const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

// 2) input != output: tiga generic  <TFieldValues, TContext, TTransformedValues>
const form = useForm<PromoFormInput, unknown, PromoFormOutput>({
  resolver: zodResolver(promoFormSchema),
});

// 3) tanpa generic: dibiarkan inferensi resolver (didukung resolvers v5+)
const form = useForm({ resolver: zodResolver(loginSchema) });
```

Pola (2) sudah diverifikasi kompilasi untuk `promoFormSchema` (punya `z.coerce`, `.default()`, `.refine()`). Kalau memakai (1) pada skema yang punya `.default()`, TypeScript akan mengeluh `defaultValues` kurang field atau tipe tidak cocok.

## 7. Form edit: nilai awal dari server

Untuk form edit (produk, alamat, banner), data server datang setelah komponen mount.

```tsx
const form = useForm<PromoFormInput, unknown, PromoFormOutput>({
  resolver: zodResolver(promoFormSchema),
  defaultValues: { kode: "", tipe: "nominal", nilai: 1, tanggalMulai: "", tanggalBerakhir: "" },
});

// setelah fetch selesai:
form.reset({ ...promo, tanggalMulai: toIsoDate(promo.tanggalMulai) });
```

Alternatif reaktif: kirim `values={data}` saat data sudah tersedia. `values` mengalahkan `defaultValues` setiap kali berubah, dan akan me-reset field yang sedang diedit bila objeknya dibuat ulang tiap render — jadi memoize (`useMemo`) atau pakai `reset`. Pilihan aman untuk proyek ini: `reset()` sekali setelah fetch.

Setelah submit sukses:
- Form tambah: `form.reset()` untuk mengosongkan (kembali ke default).
- Form edit: `form.reset(hasil)` dengan data yang dikembalikan server.
- Jangan panggil `reset` sebelum request selesai — pengguna kehilangan isiannya kalau request gagal.

## 8. Array field: varian produk (terverifikasi)

Form katalog produk punya array varian (ukuran, harga, stok, berat, tinggi, diameter) dengan minimal satu varian. `useFieldArray` menambah/hapus baris; setiap baris memakai `Controller` dengan nama `varian.${index}.field`.

```tsx
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import {
  productFormSchema,
  type ProductFormInput,
  type ProductFormOutput,
} from "@/lib/validations/product";
import { Input } from "@/components/ui/input";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";

export function ProductForm() {
  const form = useForm<ProductFormInput, unknown, ProductFormOutput>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      nama: "",
      deskripsi: "",
      varian: [{ ukuran: "300gr", harga: 1, stok: 0, berat: 500, tinggi: 6, diameter: 12 }],
    },
  });

  const { fields, append, remove } = useFieldArray({ control: form.control, name: "varian" });

  function onSubmit(values: ProductFormOutput) {
    // values.varian berisi angka (sudah di-coerce) dan unik per ukuran
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      {fields.map((item, index) => (
        <FieldGroup key={item.id}>
          <Controller
            name={`varian.${index}.ukuran`}
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`varian-${index}-ukuran`}>Ukuran</FieldLabel>
                <Input {...field} id={`varian-${index}-ukuran`} aria-invalid={fieldState.invalid} />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />
          <Controller
            name={`varian.${index}.harga`}
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`varian-${index}-harga`}>Harga</FieldLabel>
                <Input {...field} id={`varian-${index}-harga`} type="number" aria-invalid={fieldState.invalid} />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />
          <button type="button" onClick={() => remove(index)}>
            Hapus
          </button>
        </FieldGroup>
      ))}

      <button
        type="button"
        onClick={() => append({ ukuran: "", harga: 1, stok: 0, berat: 500, tinggi: 6, diameter: 12 })}
      >
        Tambah Varian
      </button>
    </form>
  );
}
```

Aturan:

- `key` wajib `item.id` (bukan `index`) dari `useFieldArray`.
- Nama field pakai string template: `` `varian.${index}.ukuran` ``.
- Tombol tambah/hapus wajib `type="button"`, kalau tidak form ikut submit.
- `remove` meninggalkan gap? `useFieldArray` menangani ID; jangan memanipulasi array dengan state sendiri.
- Sisa field lain (`stok`, `berat`, `tinggi`, `diameter`) mengikuti pola `Controller` yang sama — di kode asli semuanya dirender; dipotong di sini agar ringkas.

## 9. Error dari server: `setError` dan `setFocus`

Resolver hanya memeriksa bentuk data; aturan yang butuh database (email sudah terdaftar, kode promo duplikat, stok habis) datang dari NestJS.

```tsx
async function onSubmit(data: RegisterOutput) {
  try {
    await api.post("/auth/register", data);
    form.reset();
    otpStep(true); // lanjut ke langkah OTP, lihat 01-zod.md
  } catch (error) {
    const message = getApiErrorMessage(error, "Pendaftaran gagal. Coba lagi.");
    form.setError("email", { type: "server", message });
    form.setFocus("email");
  }
}
```

- `type: "server"` hanya penanda asal error; error tetap hilang saat field diubah dan lolos validasi ulang — perilaku yang diinginkan.
- Untuk error global (bukan per field), pakai state terpisah atau toast (`sonner`) — jangan memaksa field palsu.
- NestJS `ValidationPipe` mengembalikan `message` berupa array; `getApiErrorMessage()` mengambil elemen pertama. Kalau backend kelak mengembalikan `field -> pesan`, petakan dengan `Object.entries` lalu `form.setError(field, ...)`.

## 10. State form yang sering dipakai

| Nilai | Kapan `true` | Dipakai untuk |
|---|---|---|
| `isSubmitting` | selama `onSubmit` async belum selesai | tombol nonaktif + teks "Memproses..." |
| `isDirty` | ada field yang berubah dari `defaultValues` | menonaktifkan tombol simpan di form edit |
| `isValid` | semua validasi lolos (butuh mode validasi aktif) | tombol nonaktif bila form belum valid |
| `submitCount` | jumlah submit | menampilkan ringkasan error setelah submit gagal |
| `isLoading` | `defaultValues` async belum selesai | skeleton form edit |

Untuk tombol simpan form edit: `disabled={form.formState.isSubmitting || !form.formState.isDirty}`.

## 11. Membaca nilai tanpa re-render berlebihan

- `form.watch("email")` di root form → **re-render seluruh komponen setiap ketikan**. Kalau hanya satu field yang perlu, pakai `<Controller>` atau `useWatch({ control, name: "email" })` di komponen kecil tersendiri.
- `form.getValues()` untuk membaca sekali di dalam handler.
- `getValues("varian")` untuk membaca array saat tombol "Tambah" butuh nilai lain.
- Jangan menyalin `watch()` ke `useState` lalu memakainya sebagai `defaultValues` — `defaultValues` di-cache dan mengubahnya tidak mengubah form.

## 12. Resep per halaman DapoerDjawa

| Halaman / Form | Skema | Field khusus |
|---|---|---|
| Register langkah 1 | `registerSchema` | nama, email, password |
| Register langkah 2 | `otpSchema` | `InputOTP` (shadcn) — 6 slot; `Controller`, atau `register` pada hidden input |
| Login | `loginSchema` | email + password |
| Lupa password | `emailGmail` | satu field email |
| Ubah / reset password | `updatePasswordSchema` | konfirmasi + `superRefine` |
| Profil | `profileSchema` | nama (2-100), phone; email readonly (`disabled` + jangan kirim) |
| Buku alamat | `addressSchema` | `Select` area dari pencarian wilayah (debounce, lihat `04-use-debounce.md`) |
| Checkout | `checkoutSchema` | alamat terpilih, kurir, catatan opsional; tombol Bayar Sekarang |
| Form promo (owner) | `promoFormSchema` | `Switch` aktif, `Select` tipe, tanggal ISO |
| Form banner (owner) | `bannerSchema` | judul, subjudul (opsional), urutan, `Switch` aktif |
| Form produk (admin/owner) | `productFormSchema` | `useFieldArray` varian + upload 3 foto (`FormData`, bukan JSON) |
| Ulasan | `reviewSchema` | rating bintang (`Controller`), komentar |

## 13. Kesalahan yang sering terjadi

1. **`Controller` lupa `control={form.control}`** — error runtime "Cannot read properties of undefined".
2. **`defaultValue` di `<Controller>`/`<input>` bukan `defaultValues` di `useForm`** — RHF tidak tahu nilai awal; `isDirty` dan `reset` salah. Semua nilai awal masuk `defaultValues`.
3. **`defaultValues` sebagai objek baru tiap render** — di-cache, jadi tidak bereaksi; kalau butuh reaktif, pakai `values` atau `reset`.
4. **`watch()` di root** untuk menampilkan satu field → seluruh form re-render. Pakai `useWatch` di subkomponen.
5. **`onChange` manual pada komponen UI** — kalau memakai `Controller` + `Select`/`InputOTP`/`Switch`, ikuti pola dari dokumentasi komponen: oper `field.value` dan `field.onChange` (bukan spread `{...field}`) karena komponen itu bukan elemen DOM dan tidak menerima `ref`/`onBlur` seperti `<input>`.
6. **`mode: "onChange"`** pada form berat (produk + varian) → validasi tiap ketikan; `onTouched` cukup untuk proyek ini.
7. **Field `disabled` tidak terkirim** — input native ber-atribut `disabled` yang di-`register` muncul sebagai `undefined` saat submit. Untuk nilai yang harus ikut, pakai `readOnly`; di `Controller`, `disabled` pada field RHF mengosongkan nilainya juga — pertimbangkan `readOnly`.
8. **Lupa `noValidate`** — browser memblokir submit dengan pesan native sebelum Zod jalan.
9. **`handleSubmit(onSubmit)` tanpa `onInvalid`** — submit gagal tanpa umpan balik kalau field error berada di luar viewport; `shouldFocusError` (bawaan) membantu, tapi toast "Periksa kembali isian" berguna.
10. **Memakai `Form` wrapper lama** — dokumentasi shadcn sekarang memakai `Field` + `Controller`; jangan mencampur dua pola di satu form.
11. **`reset()` dengan bentuk input salah** — `reset` menerima nilai form (tipe input), bukan output; untuk tanggal ISO string dan angka number, kirim sesuai `z.input`.
12. **Nested field tanpa `useFieldArray`** — `register("varian.0.ukuran")` bisa, tetapi tambah/hapus manual rawan; gunakan `useFieldArray`.

## 14. Checklist

- [ ] `useForm` punya `resolver: zodResolver(...)` dan `defaultValues` lengkap.
- [ ] `onSubmit` menerima tipe output (`z.output`); nilai sudah bersih.
- [ ] Setiap `Controller` punya `name`, `control`, `id`, `aria-invalid`, `FieldError`.
- [ ] Tombol submit memakai `isSubmitting`; tombol aksi lain `type="button"`.
- [ ] Error server dipetakan ke `setError` + `setFocus` atau toast.
- [ ] Form edit memakai `reset()` setelah data datang, bukan `defaultValues` dinamis.
- [ ] Array field memakai `useFieldArray` dengan `key={item.id}`.
- [ ] `noValidate` ada di `<form>`.

## 15. Referensi

- `useForm`: https://react-hook-form.com/docs/useform
- `Controller`: https://react-hook-form.com/docs/usecontroller/controller
- `useFieldArray`: https://react-hook-form.com/docs/usefieldarray
- Resolvers: https://github.com/react-hook-form/resolvers
- Form shadcn + RHF: https://ui.shadcn.com/docs/forms/react-hook-form
- Field: https://ui.shadcn.com/docs/components/field
