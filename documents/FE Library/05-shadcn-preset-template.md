# Preset & Template shadcn/ui — Catatan Library

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     DapoerDjawa — E:\UAS (frontend Next.js 16.5.3, React 19.3.1, Tailwind CSS 4.3.3, TypeScript 5)
PAKET      shadcn CLI 4.24.1 (shadcn/cli v4), @import "shadcn/tailwind.css"
DIVERIFIKASI  `init -b radix -p nova -y` dijalankan di proyek uji Next 16.5.3 + Tailwind 4.3.3 (E:\HermesAgent\cache\scratch\shadcn-probe); isi components.json, daftar preset, dan output `info`/`preset decode` di bawah adalah hasil nyata CLI 4.24.1

shadcn/ui bukan library komponen yang di-`npm install` lalu di-import dari `node_modules`; CLI-nya menyalin kode komponen ke `src/components/ui`, lalu kode itu milik proyek dan boleh diubah. Sejak CLI v4 (Maret 2026) ada tiga konsep baru: **preset** (satu kode pendek yang mengemas seluruh konfigurasi desain: warna, tema, ikon, font, radius), **template** (scaffold proyek: `next`, `vite`, `start`, `react-router`, `laravel`, `astro`), dan **base** (primitif komponen: `radix`, `base`, `aria`, `ui-sdk`).

## 1. Kondisi proyek sekarang

| Hal | Nilai | Implikasi untuk shadcn |
|---|---|---|
| Framework | Next.js 16.5.3 (App Router, `src/`) | `init` mendeteksi `next-app`, `rsc: true` |
| React | 19.3.1 | komponen klien butuh `"use client"` (CLI menambahkannya) |
| Tailwind | 4.3.3 via `@tailwindcss/turbopack`, `@import "tailwindcss"` di `src/app/globals.css` | `tailwind.config` kosong di `components.json`; token ditulis sebagai CSS variables |
| Alias | `@/*` → `./src/*` (tsconfig) | `aliases` di `components.json` memakai `@/` |
| Config Next | `cacheComponents: true`, `partialPrefetching: true`, `turbopack` | tidak mengganggu CLI; jaga agar `"use client"` tetap di komponen interaktif |
| Status kode | masih boilerplate (`src/app/page.tsx` bawaan, `src/lib/api.ts` fetch helper) | belum ada `components.json`, `src/components`, atau `src/lib/utils.ts` |

`frontend/package.json` belum memuat radix/base UI, `class-variance-authority`, `lucide-react`, `sonner`, atau `shadcn` — semuanya akan ditambahkan oleh `init`/`add`.

## 2. Instalasi ke proyek yang sudah ada

```bash
cd E:/UAS/frontend
npx shadcn@latest init
```

CLI akan: memeriksa framework (Next.js), memeriksa Tailwind (v4), memeriksa alias `@/`, menulis `components.json`, memasang dependensi, menyesuaikan font di `layout.tsx`, membuat `src/lib/utils.ts`, dan memperbarui `src/app/globals.css`.

Mode non-interaktif (pilih sendiri base dan preset):

```bash
npx shadcn@latest init -b radix -p nova -y
```

Opsi `init` penting (dari `npx shadcn@latest init --help`):

| Flag | Arti |
|---|---|
| `-t, --template <template>` | `next`, `vite`, `start`, `react-router`, `laravel`, `astro` |
| `-b, --base <base>` | primitif: `radix`, `base`, `aria`, `ui-sdk` |
| `-p, --preset [name]` | nama preset (`nova`, `vega`, `maia`, `lyra`, `mira`, `luma`, `sera`, `rhea`) atau kode preset |
| `-y, --yes` | lewati konfirmasi (bawaan `true`) |
| `-c, --cwd <cwd>` | folder kerja |
| `-f, --force` | paksa tulis ulang konfigurasi |
| `-n, --name <name>` | nama proyek baru (saat membuat proyek, bukan proyek yang sudah ada) |
| `--css-variables` / `--no-css-variables` | pakai CSS variables (bawaan) atau utilitas warna inline |
| `--monorepo`, `--rtl`, `--pointer` | monorepo, dukungan RTL, kursor pointer pada tombol |
| `--reinstall` / `--no-reinstall` | pasang ulang komponen UI yang sudah ada |

Catatan verifikasi: `-d` (`--defaults`) di CLI 4.24.1 mencetak `--template=next --preset=base-nova`, padahal `--preset base-nova` ditolak ("Invalid preset: base-nova. Available presets: nova, vega, maia, lyra, mira, luma, sera, rhea"). Jadi untuk non-interaktif tulis eksplisit `-b radix -p nova`, jangan mengandalkan `-d`.

### Yang dibuat/diubah (hasil nyata di proyek uji, base radix + preset nova)

File baru:

- `components.json`
- `src/lib/utils.ts` → isinya `export { cn } from "cn"` (di hasil generate ini utilitas `cn` berasal dari paket `cn`, bukan `clsx` + `tailwind-merge` buatan sendiri)
- `src/app/globals.css` ditambah di bagian atas:

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";

@custom-variant dark (&:is(.dark *));
```

  lalu blok `@theme inline` + `:root` + `.dark` berisi token (background, foreground, primary, …) — total 128 baris di proyek uji.
- `src/app/layout.tsx` dapat diperbarui (di proyek uji: font `Geist` dengan variable `--font-sans` + import `cn`). Proyek ini sudah memakai `Geist`/`Geist_Mono` dengan variable `--font-geist-sans`/`--font-geist-mono` — **periksa diff layout.tsx** dan pertahankan nama variable yang dipakai `globals.css` proyek (`--font-sans: var(--font-geist-sans)`).

Dependensi yang ditambahkan (base radix + preset nova): `class-variance-authority`, `cn`, `lucide-react`, `radix-ui`, `shadcn`, `tw-animate-css`. Base lain menambah paket primitif berbeda; daftar di atas khusus base radix.

## 3. Preset

Preset adalah kode pendek hasil shadcn/create yang menyimpan style, base color, theme, chart color, icon library, font, radius, menu accent. Alur:

1. Buka https://ui.shadcn.com/create — atur warna, font, ikon, radius, pratinjau komponen, salin kode (contoh format: `b2fA`).
2. Terapkan ke proyek:

```bash
npx shadcn@latest init --preset b2fA -b radix
```

3. Mengganti preset di proyek yang sudah berjalan: jalankan `init --preset <kode>` lagi; CLI mengonfigurasi ulang konfigurasi dan komponen. Ini cara resmi berpindah design system tanpa menghapus manual.

Perintah pemeriksaan:

| Perintah | Fungsi |
|---|---|
| `npx shadcn@latest info` | ringkasan proyek: framework, versi, tailwind, alias, style, base, kode preset, font, radius |
| `npx shadcn@latest preset decode <kode>` | uraian preset dari kode (bukan dari nama; `decode nova` akan gagal) |
| `npx shadcn@latest preset url <kode>` | URL `https://ui.shadcn.com/create?preset=<kode>` |
| `npx shadcn@latest preset open <kode>` | buka preset di browser |
| `npx shadcn@latest preset resolve` | resolusi preset dari proyek saat ini |

Contoh keluaran `preset decode b2fA` yang dihasilkan `init -b radix -p nova`:

```
Preset
  code         b2fA
  version      b
  style        nova
  baseColor    neutral
  theme        neutral
  chartColor   neutral
  iconLibrary  lucide
  font         geist
  fontHeading  inherit
  radius       default
  menuAccent   subtle
  menuColor    default
  url          https://ui.shadcn.com/create?preset=b2fA
```

Preset bernama yang tersedia di CLI 4.24.1: `nova`, `vega`, `maia`, `lyra`, `mira`, `luma`, `sera`, `rhea`. Kode preset (seperti `b2fA`) adalah bentuk lain yang bisa dipakai di `--preset`.

Rekomendasi untuk DapoerDjawa (opini): mulai `-b radix -p nova` (netral, contoh dokumentasi paling banyak, ekosistem Radix matang), lalu sesuaikan `--primary`/`--radius` di `globals.css` ke palet hangat (karamel/amber) lewat token — tidak perlu preset kustom dulu. Kalau ingin konsisten lintas tim, buat preset di shadcn/create dan simpan kodenya di catatan proyek.

## 4. Template

Template hanya relevan saat **membuat proyek baru**; proyek ini sudah ada, jadi cukup `init` tanpa `--template`.

```bash
npx shadcn@latest init -t next --name toko-baru -p nova
# atau alias:
npx shadcn@latest create -t next -p nova
```

| Template | Keterangan |
|---|---|
| `next` | Next.js App Router; dark mode termasuk |
| `vite` | Vite + React |
| `start` | TanStack Start |
| `react-router` | React Router |
| `astro` | Astro |
| `laravel` | Laravel (tidak mendukung `--monorepo`) |

Varian: `--monorepo` (struktur `apps/web` + `packages/ui`), `--rtl`.

## 5. `components.json` hasil generate (base radix + preset nova)

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "radix-nova",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/app/globals.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "iconLibrary": "lucide",
  "rtl": false,
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "menuColor": "default",
  "menuAccent": "subtle",
  "registries": {}
}
```

| Field | Arti |
|---|---|
| `style` | gabungan base + preset: `radix-nova`, `base-nova`, dst. Tidak bisa diubah manual setelah init — ganti lewat `init --preset` |
| `rsc` | `true`: CLI menambahkan `"use client"` pada komponen yang butuh |
| `tailwind.config` | kosong untuk Tailwind v4 |
| `tailwind.css` | path CSS yang diimport Tailwind (`src/app/globals.css`) |
| `tailwind.baseColor` | warna netral dasar (`neutral`, `stone`, `zinc`, `mauve`, `olive`, `mist`, `taupe`); tidak bisa diubah setelah init |
| `tailwind.cssVariables` | `true` = token semantik (`bg-primary`, `text-muted-foreground`); install-time choice |
| `iconLibrary` | `lucide` mengikuti preset |
| `registries` | registry tambahan (mis. `@acme`), dibiarkan `{}` sampai perlu |

## 6. Menambah komponen

```bash
npx shadcn@latest add button card input field input-otp carousel dialog sheet table pagination tabs badge select textarea switch dropdown-menu sonner chart accordion breadcrumb skeleton alert separator label
```

Perilaku yang terverifikasi:

- `add field` ikut menarik `label` dan `separator` (dependensi komponen), plus paket `cn`.
- `add input-otp` menarik paket `input-otp` (dipakai untuk OTP 6 digit di register).
- `add` menulis ke `src/components/ui/`; `--overwrite` menimpa file yang sudah ada (hati-hati: edit lokal hilang).
- `--dry-run` menampilkan daftar file + dependensi tanpa menulis; `--view` menampilkan isi file; `--diff` membandingkan dengan versi registry.
- Komponen hasil generate (base radix) mengimpor `cn` dari paket `cn` dan primitif dari `radix-ui` (paket payung), contoh `button.tsx`: `import { Slot } from "radix-ui"`.

Pemetaan komponen untuk halaman DapoerDjawa:

| Halaman / fitur | Komponen shadcn |
|---|---|
| Login, Register, Lupa/Ubah Password | `card`, `field`, `input`, `button`, `input-otp`, `alert` |
| Navbar + keranjang | `navigation-menu` atau `dropdown-menu`, `badge`, `sheet` (menu mobile), `button` |
| Beranda | `carousel` (hero banner), `card`, `skeleton`, `badge` |
| Detail produk | `breadcrumb`, `tabs` atau `radio-group` (varian), `badge` (stok), `dialog` (konfirmasi tambah keranjang), `avatar` (ulasan) |
| Keranjang / Checkout | `table` atau `card`, `select` (alamat/kurir), `textarea` (catatan), `separator`, `alert`, `dialog` |
| Riwayat & Status Pesanan | `tabs` (filter status), `table`, `dialog`, `progress`/`badge` |
| Dashboard Owner/Admin | `sidebar`, `tabs`, `table`, `select`, `dialog`, `sonner` (notifikasi), `chart` (grafik pendapatan), `accordion` (8 langkah FP-Growth), `pagination` |
| Form produk | `field`, `input`, `textarea`, `switch`, `button`, `dialog` (hapus) |

## 7. Tema: token CSS

Semua komponen memakai token semantik, bukan warna hard-code:

| Token | Memengaruhi |
|---|---|
| `background` / `foreground` | latar & teks halaman |
| `card` / `card-foreground` | kartu, panel dashboard |
| `popover` / `popover-foreground` | dropdown, popover, dialog |
| `primary` / `primary-foreground` | tombol utama, badge, aksen |
| `secondary` / `muted` / `accent` | tombol sekunder, teks redup, hover |
| `destructive` | hapus, error, stok habis |
| `border`, `input`, `ring` | garis, border input, focus ring |
| `chart-1` … `chart-5` | grafik dashboard |
| `sidebar-*` | sidebar dashboard |
| `--radius` | skala radius (`radius-sm` … `radius-4xl` diturunkan dari sini) |

Menambah token baru (mis. `warning` untuk stok terbatas):

```css
:root {
  --warning: oklch(0.84 0.16 84);
  --warning-foreground: oklch(0.28 0.07 46);
}
.dark {
  --warning: oklch(0.41 0.11 46);
  --warning-foreground: oklch(0.99 0.02 95);
}
@theme inline {
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
}
```

Setelah itu `bg-warning` / `text-warning-foreground` tersedia. Dark mode bekerja dengan menimpa token yang sama di bawah `.dark`; untuk toggle manual perlu ThemeProvider (mis. `next-themes`) — belum ada di proyek ini.

Catatan proyek: `globals.css` sekarang mendefinisikan `--background`/`--foreground` sendiri dan `@theme inline` untuk font. Setelah `init`, `@import "tailwindcss"` harus tetap baris pertama; import `tw-animate-css` dan `shadcn/tailwind.css` menyusul di bawahnya. Token lama yang bentrok akan ditimpa blok `:root` baru — periksa hasilnya.

## 8. Integrasi dengan React Hook Form + Zod

Dokumentasi shadcn saat ini memakai `Field` + `Controller`, bukan wrapper `<Form>` lama (halaman `docs/components/form` sekarang mengarah ke panduan `docs/forms/react-hook-form`). Anatomi:

```tsx
<Controller
  name="email"
  control={form.control}
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={field.name}>Email</FieldLabel>
      <Input {...field} id={field.name} aria-invalid={fieldState.invalid} />
      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
    </Field>
  )}
/>
```

`FieldError` menerima `errors?: Array<{ message?: string } | undefined>` (terverifikasi dari `field.tsx` hasil generate), jadi `errors={[fieldState.error]}` valid walau `fieldState.error` bisa `undefined`. `Field` punya prop `orientation` (`vertical` bawaan, `horizontal`, `responsive`). Contoh lengkap ada di `02-react-hook-form.md`.

## 9. Memperbarui komponen

```bash
npx shadcn@latest add button --diff      # lihat perubahan registry vs file lokal
npx shadcn@latest add button --dry-run   # daftar file/deps tanpa menulis
npx shadcn@latest add button --view      # isi file
```

Karena kode komponen ada di repo, pembaruan bersifat manual: pakai `--diff` untuk melihat apa yang berubah, lalu salin bagian yang perlu. Jangan `--overwrite` komponen yang sudah dikustomisasi tanpa diff.

## 10. Kesalahan yang sering terjadi

1. **Menjalankan `init` dari root `E:\UAS`** — CLI tidak menemukan proyek Next (package.json root bukan frontend); jalankan di `E:/UAS/frontend`.
2. **`--preset base-nova`** — bukan nama preset yang valid; nama = `nova`/`vega`/…, sedangkan kode = `b2fA` dsb. (terverifikasi).
3. **Mengandalkan `-d`** — nilainya mencetak preset yang justru ditolak `-p`; tulis `-b` dan `-p` eksplisit.
4. **Menambah `tailwind.config.js` versi lama** — proyek ini Tailwind v4; `tailwind.config` di `components.json` harus kosong.
5. **Menimpa `globals.css` manual** — `init` menambah blok besar; kalau file sudah punya token sendiri, gabungkan dan periksa `@import` ganda.
6. **Lupa `"use client"`** — `Field` hasil generate sudah `"use client"`, tetapi komponen form yang memanggil `useForm` wajib punya directive sendiri di baris pertama.
7. **Memakai `<Form>`/`FormField` lama dari tutorial** — komponen itu tidak lagi jadi pola utama; pakai `Field` + `Controller`.
8. **`style` diubah manual di `components.json`** — style (dan baseColor, cssVariables) tidak bisa diganti dengan edit tangan; gunakan `init --preset`.
9. **`add --overwrite` pada komponen yang sudah diubah** — hilang edit lokal; selalu `--diff` dulu.
10. **Registries privat dengan token** — `components.json` mendukung `headers` dan `${ENV_VAR}` untuk registry privat; jangan pernah menaruh token literal di file yang di-commit.
11. **Mengira `shadcn` masuk `node_modules` sebagai library komponen** — paket `shadcn` yang terpasang adalah CLI + CSS (`shadcn/tailwind.css`); komponennya tetap file di `src/components/ui`.
12. **Menghapus `src/lib/utils.ts`** — komponen hasil generate mengimpor `@/lib/utils` (yang mengekspor `cn`); kalau dihapus, semua komponen gagal build.

## 11. Langkah eksekusi di proyek ini

1. `cd E:/UAS/frontend`
2. Pastikan working tree bersih (repo saat ini belum punya commit — `git status` dulu).
3. `npx shadcn@latest init -b radix -p nova -y`
4. Periksa `git status` / file hasil: `components.json`, `src/lib/utils.ts`, `src/app/globals.css`, `src/app/layout.tsx` (font). Pastikan `@import "tailwindcss"` tetap paling atas dan alias `@/*` benar.
5. `npx shadcn@latest add button card field input input-otp` sebagai uji coba, lalu `npm run build` untuk memastikan Next 16 + React 19 + Tailwind 4 tetap build.
6. Lanjut tambah komponen sesuai tabel §6.
7. `npx shadcn@latest info` untuk mencatat style, base, dan kode preset di catatan proyek.

## 12. Checklist

- [ ] `init` dijalankan di `frontend/`, `components.json` terbentuk dengan style `radix-nova` (atau base yang dipilih).
- [ ] `globals.css` berisi `@import "tailwindcss"`, `tw-animate-css`, `shadcn/tailwind.css` dengan urutan benar.
- [ ] `src/lib/utils.ts` ada dan mengekspor `cn`.
- [ ] `layout.tsx` tetap memakai variable font yang cocok dengan `globals.css`.
- [ ] Komponen yang ditambahkan cocok dengan daftar kebutuhan §6, tidak berlebihan.
- [ ] Form memakai `Field` + `Controller` + `react-hook-form` + `zodResolver`.
- [ ] `npm run build` dan `npm run lint` lolos setelah penambahan.
- [ ] Kode preset (jika kustom) dicatat di dokumen proyek.

## 13. Referensi

- Instalasi Next.js: https://ui.shadcn.com/docs/installation/next
- CLI (init/add/preset): https://ui.shadcn.com/docs/cli
- Changelog CLI v4 (preset, template, skills): https://ui.shadcn.com/docs/changelog/2026-03-cli-v4
- components.json: https://ui.shadcn.com/docs/components-json
- Theming / token: https://ui.shadcn.com/docs/theming
- Form + React Hook Form: https://ui.shadcn.com/docs/forms/react-hook-form
- Field: https://ui.shadcn.com/docs/components/field
- Preset builder: https://ui.shadcn.com/create
