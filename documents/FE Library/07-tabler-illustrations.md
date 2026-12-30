# Tabler Illustrations — Catatan Library

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     E:\UAS (frontend Next.js 16.5.3, React 19.3.1, Tailwind 4.3.3, shadcn/ui)
PAKET      Tabler Illustrations (produk berbayar, bukan paket npm) — 154 ilustrasi, rilis terbaru yang disebut tabler.io: v1.21; lisensi personal/team, MIT **tidak** berlaku
DIVERIFIKASI  Struktur folder, nama variabel CSS, dan format dibaca dari docs.tabler.io/illustrations (contents, customization, license) pada 28 Des 2026; daftar 154 nama diunduh dari tabler.io/illustrations.md; contoh komponen inline di §6 lolos `tsc --noEmit` strict di E:\HermesAgent\cache\scratch\fe-notes-probe. Paket berbayarnya sendiri tidak diunduh — artwork asli tidak diuji.

Tabler Illustrations adalah 154 ilustrasi SVG untuk empty state, halaman error, onboarding, dan bagian marketing — bergaya sama dengan Tabler Icons. **Berbeda dari ikonnya, ilustrasi ini bukan open source dan bukan paket npm**: yang gratis hanya PNG set (Basic, pemakaian pribadi), sedangkan SVG, warna kustom, dark mode, dan hak komersial ada di paket Premium ($49 sekali bayar per 28 Des 2026). Tidak ada `npm i tabler-illustrations`; file SVG diunduh manual lalu disalin ke proyek.

## 1. Lisensi — baca ini dulu

| Paket | Harga | Isi | Batasan |
|---|---|---|---|
| Basic | Gratis | 154 ilustrasi, PNG saja, light + dark | **pemakaian pribadi saja**, tanpa SVG, tanpa komersial |
| Premium | $49 sekali bayar | 154 ilustrasi: SVG light/dark, `svg-css-variables`, `svg-css-autodark`, PNG (transparan & berbackground), PDF, EPS, Figma, warna kustom | satu pengguna; boleh produk komersial & klien |
| Premium for teams | $239 | sama, sampai 10 orang | – |
| All Package | $69 / $339 tim | Premium + admin template + 7056 ikon premium + 80 template email | – |

Aturan lisensi yang memengaruhi proyek (dari docs.tabler.io/illustrations/license):

- Boleh: membuat produk akhir tanpa batas, memodifikasi ilustrasi, memakai di produk yang dijual ke end user, membuat aplikasi SaaS komersial.
- Tidak boleh: mendistribusikan ulang ilustrasi/derivatifnya terpisah dari produk akhir; memakai ilustrasi di produk yang **open source dan tersedia bebas** untuk end user; membuat UI kit/template/starter kit dari ilustrasi; membagikan akses ke pembeli lain.
- Konsekuensi praktis: jangan menaruh file SVG Premium di repo publik (GitHub publik, ZIP tugas yang dibagikan) karena itu redistribusi aset. Untuk UAS: pakai Basic PNG bila hanya presentasi pribadi, atau beli Premium lalu simpan file di folder yang di-`.gitignore` (atau repo privat) dan catat pembeliannya; jangan commit asetnya.

Harga dan isi paket adalah data 28 Des 2026 — cek ulang di https://tabler.io/pricing sebelum membeli.

## 2. Isi paket dan struktur folder

Hasil ekstrak ZIP (dari docs.tabler.io/illustrations/contents):

```
tabler-illustrations/
├── eps/{light,dark}/              # vektor untuk cetak
├── figma/                         # file sumber Figma
├── pdf/{light,dark}/
├── png/{light,dark}/              # 1600×1200, latar transparan
├── png-background/{light,dark}/   # 1600×1200, latar solid
├── svg/{light,dark}/              # SVG biasa (warna hard-code)
├── svg-css-autodark/              # satu file, ikut prefers-color-scheme
└── svg-css-variables/{light,dark}/ # warna lewat CSS variable, bisa di-override
```

Semua ilustrasi berasio 4:3 dengan `viewBox="0 0 800 600"` (contoh SVG di docs customization). Nama file = nama ilustrasi, mis. `empty-cart.svg`, `session-expired.svg`.

Catatan hitungan: halaman docs.tabler.io/illustrations masih menyebut "144 illustrations", sedangkan tabler.io/illustrations (judul halaman) dan daftar nama yang diunduh menyebut **154**. Pakai 154 sebagai acuan.

Daftar 154 nama (terverifikasi dari tabler.io/illustrations.md) yang relevan untuk DapoerDjawa:

| Nama file | Cocok untuk |
|---|---|
| `empty-cart` | keranjang kosong |
| `empty-state` | dasbor/tabel tanpa data |
| `no-results` | pencarian produk/pesanan tanpa hasil |
| `search` | halaman pencarian |
| `not-found` | 404 / produk tidak ditemukan |
| `error` | "Gagal Memuat Pesanan" / error umum |
| `session-expired` | sesi berakhir di Riwayat Pesanan |
| `no-connection` | halaman offline |
| `loading` | memuat data |
| `wait` | menunggu pembayaran (pending) |
| `success` | pembayaran berhasil / pesanan paid |
| `delivery` | info pengiriman / lacak paket |
| `invoice` | halaman invoice |
| `discount` | promo / kode promo |
| `gift` | halaman Hampers |
| `shopping` | katalog / belanja |
| `support` | halaman Kontak |
| `2fa`, `email`, `contract` | OTP, verifikasi email, Syarat & Ketentuan |

## 3. Integrasi di Next.js 16 (proyek ini)

Tidak ada langkah npm. Salin file yang dipakai ke `public/`:

```
frontend/public/
  illustrations/
    light/empty-cart.svg
    dark/empty-cart.svg
    css/empty-cart.svg        # opsional: salinan dari svg-css-variables untuk inline
```

Lalu render dengan `next/image`:

```tsx
import Image from "next/image";

export function EmptyCart() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <Image
        src="/illustrations/light/empty-cart.svg"
        alt=""
        width={320}
        height={240}
        priority={false}
      />
      <p className="text-muted-foreground">Keranjang masih kosong.</p>
      <a href="/kue-kering">Lihat kue kering</a>
    </div>
  );
}
```

Fakta Next 16.5.3 yang relevan (dari `node_modules/next/dist/docs/app/api-reference/components/image.md` di proyek uji):

- `next/image` **tidak** mengoptimasi SVG; bila `src` berakhiran `.svg`, Next otomatis memperlakukannya `unoptimized` dan menyajikan file langsung. Jadi tidak perlu `images.dangerouslyAllowSVG: true` untuk file lokal di `public/`.
- `dangerouslyAllowSVG` hanya untuk melewatkan SVG melalui Image Optimization API (proksi); docs menyarankan `unoptimized` dan mengingatkan risiko XSS. Jangan aktifkan tanpa alasan.
- `<img>` biasa memicu peringatan ESLint `@next/next/no-img-element` (rule `warn` di `@next/eslint-plugin-next` yang dipakai `eslint-config-next/core-web-vitals` proyek ini).

`alt=""` untuk ilustrasi dekoratif (teks di sebelahnya sudah menjelaskan). Bila ilustrasi berdiri sendiri tanpa teks status, isi `alt` singkat ("Keranjang belanja kosong").

## 4. Tiga varian warna dan kapan memakainya

| Varian | File | Perilaku | Pakai bila |
|---|---|---|---|
| SVG biasa | `svg/light/`, `svg/dark/` | warna tetap (hard-code) | tema terang/gelap dipilih manual; cukup pakai `<Image>` |
| Auto-dark | `svg-css-autodark/` | ikut `prefers-color-scheme` saat di-`<img>`; saat inline ikut `data-bs-theme="dark"` atau kelas `theme-dark` | tidak mau mengurus dua file; tema mengikuti setelan sistem |
| CSS variables | `svg-css-variables/{light,dark}/` | warna diambil dari `--tblr-illustrations-primary` dan `--tblr-illustrations-skin` | mau warna mengikuti brand/tema shadcn |

Catatan proyek: shadcn memakai kelas `.dark` pada `<html>`, bukan `data-bs-theme="dark"`. Auto-dark **tidak** akan merespons `.dark`; ia hanya merespons setelan sistem (sebagai `<img>`) atau `data-bs-theme`/`theme-dark` (saat inline). Karena itu untuk dark mode shadcn pilih salah satu:

1. Inline versi `svg-css-variables` lalu override variable di bawah `.dark` (§6), atau
2. Simpan dua file dan tampilkan salah satu sesuai tema (butuh theme provider/`useTheme`), atau
3. Tambahkan `data-bs-theme="dark"` pada `<html>` berdampingan dengan `.dark` (hack; hanya bila pakai auto-dark inline).

## 5. CSS variables untuk pewarnaan

Dari docs customization, versi `svg-css-variables` menulis gaya seperti:

```html
<path fill="#0455A4" style="fill: #0455a4; fill: var(--tblr-illustrations-primary, var(--tblr-primary, #0455a4))" ... />
<path fill="#FFCB9D" style="fill: #ffcb9d; fill: var(--tblr-illustrations-skin, #ffcb9d)" ... />
```

Dua variable yang didokumentasikan:

| Variable | Mengatur | Fallback |
|---|---|---|
| `--tblr-illustrations-primary` | elemen utama ilustrasi (baju, perangkat, kendaraan) | `--tblr-primary`, lalu hex asli |
| `--tblr-illustrations-skin` | warna kulit tokoh | hex asli |

Set global atau lokal:

```css
/* globals.css */
:root {
  --tblr-illustrations-primary: var(--primary);
  --tblr-illustrations-skin: #ffcb9d;
}

.dark {
  --tblr-illustrations-primary: oklch(0.7 0.15 60); /* karamel untuk tema gelap */
}
```

Atau per elemen: `<div style={{ "--tblr-illustrations-primary": "#b45309" } as React.CSSProperties}>`.

Penting: variable **tidak menembus** SVG yang dimuat lewat `<img>`/`next/image` (dokumentasi menyebutnya eksplisit). Untuk memakai CSS variables, SVG harus di-inline ke dalam DOM.

## 6. Inline sebagai komponen React

Langkah mengubah file `svg-css-variables/light/empty-cart.svg` menjadi komponen:

1. Buka file SVG, salin isinya ke `src/components/illustrations/empty-cart.tsx`.
2. Buang atribut `width`/`height` di root (biarkan `viewBox="0 0 800 600"`); atur ukuran lewat `className`/width-height di pemakaian.
3. Ubah atribut kebab-case ke camelCase: `class` → `className`, `stroke-width` → `strokeWidth`, `fill-rule` → `fillRule`, `clip-rule` → `clipRule`, `stop-color` → `stopColor`, `xlink:href` → `href`, hapus `xmlns:xlink`.
4. Bungkus dengan tipe `SVGProps<SVGSVGElement>` dan tambahkan `role="img"` + `aria-label` (atau `aria-hidden` bila dekoratif).
5. Jangan memakai `dangerouslySetInnerHTML` untuk file berbayar yang tidak jelas asalnya; menyalin ke TSX lebih aman dan bisa di-tree-shake.

Struktur komponen (contoh terverifikasi kompilasi; artwork di bawah placeholder buatan sendiri, **bukan** artwork Tabler):

```tsx
import type { SVGProps } from "react";

export function EmptyCartIllustration({
  title = "Keranjang kosong",
  ...props
}: SVGProps<SVGSVGElement> & { title?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 800 600"
      role="img"
      aria-label={title}
      {...props}
    >
      <rect x="200" y="180" width="400" height="220" rx="24" fill="var(--tblr-illustrations-primary, #066fd1)" />
      <circle cx="400" cy="290" r="56" fill="var(--tblr-illustrations-skin, #ffcb9d)" />
    </svg>
  );
}
```

Pemakaian di halaman:

```tsx
<EmptyCartIllustration className="mx-auto h-48 w-auto" />
```

`fill="var(--tblr-illustrations-primary, #066fd1)"` valid di React karena nilai atribut diteruskan apa adanya; `h-48 w-auto` menjaga rasio 4:3 lewat viewBox.

## 7. Penempatan di halaman DapoerDjawa

| Halaman / kondisi (UI Design / PRD) | Ilustrasi | Catatan |
|---|---|---|
| `/cart` tanpa item | `empty-cart` | tombol "Lihat Kue Kering" di bawah teks |
| `/orders` belum ada pesanan; tab filter kosong | `empty-state` | jangan pakai saat sesi berakhir |
| Riwayat Pesanan saat sesi habis | `session-expired` | bedakan dari daftar kosong (UI Design menekankan ini) |
| `/checkout` "Gagal Memuat Pesanan" | `error` | sertakan tautan ke Riwayat Pesanan |
| `/order-success` sukses (paid) | `success` | – |
| `/order-success` pending | `wait` | ditemani instruksi pembayaran |
| `/offline` | `no-connection` | halaman offline |
| Pencarian produk/pesanan tanpa hasil | `no-results` | – |
| Produk tidak ditemukan / rute salah | `not-found` | – |
| `/hampers`, `/hampers-lebaran`, `/hampers-natal` | `gift` | varian musiman: `christmas-gifts`, `christmas-tree` |
| `/faq` / `/contact` | `support` | – |
| Dashboard tab Ringkasan tanpa data | `empty-state` | jangan pakai grafik kosong tanpa penjelasan |
| Invoice / unduh PDF | `invoice` | ikon lebih pas untuk tombol; ilustrasi untuk halaman |
| Promo kedaluwarsa/tidak valid | `discount` | – |
| Form promo/banner menunggu data | `loading` | bisa diganti skeleton shadcn |

Semua nama di tabel ada di daftar 154 nama resmi; nama lain cek di https://tabler.io/illustrations (pencarian per nama/tag).

## 8. Ukuran dan tata letak

- Empty state di dalam kartu/konten: lebar 280-400 px pada desktop, 200-260 px di mobile (`className="mx-auto w-full max-w-sm"`).
- Halaman penuh (404, offline, error): 360-480 px, di tengah, diikuti judul + satu tombol aksi.
- Jangan memakai ilustrasi sebagai background hero penuh layar — detail garisnya untuk 4:3, bukan cover.
- Pasangan teks: judul singkat (1 baris) + penjelasan (maks 2 baris) + satu CTA. Jangan tiga tombol.
- Di dark mode, cek kontras: versi `light` punya latar terang bawaan di dalam gambarnya; selalu pakai file `dark/` saat `.dark`, jangan mengandalkan CSS filter `invert`.

## 9. Kesalahan yang sering terjadi

1. **`npm i tabler-illustrations` / `@tabler/illustrations`** — tidak ada paket npm (cek `npm view` → ERR). Aset diunduh manual dari tabler.io.
2. **Mengira lisensinya MIT seperti ikon** — tidak; Basic hanya PNG pemakaian pribadi, SVG + komersial di Premium.
3. **Commit SVG Premium ke repo publik** — lisensi melarang redistribusi aset dan pemakaian di produk open source bebas; simpan di folder ter-`.gitignore`/repo privat.
4. **Menyalakan `dangerouslyAllowSVG: true` tanpa perlu** — untuk `.svg` lokal di `public/`, Next 16 otomatis `unoptimized`; flag itu hanya untuk proksi dan menambah risiko XSS.
5. **Mengharapkan CSS variables bekerja lewat `<img>`/`next/image`** — tidak menembus; warna kustom hanya saat SVG inline.
6. **Auto-dark dianggap ikut kelas `.dark` shadcn** — hanya ikut `prefers-color-scheme` (img) atau `data-bs-theme="dark"`/`theme-dark` (inline).
7. **Tetap memakai file `light/` di dark mode** — latar ilustrasi terang menonjol; sediakan `dark/` atau inline css-variables dengan override `.dark`.
8. **Atribut SVG kebab-case di TSX** — `stroke-width`, `fill-rule`, `class` memicu warning/error; konversi ke camelCase.
9. **`style="fill: var(--...)"` sebagai string di JSX** — tidak valid; pakai `fill="var(...)"` (atribut) atau `style={{ fill: "var(--...)" }}`.
10. **Path gambar salah** — file di `public/illustrations/...` diakses sebagai `/illustrations/...` (relatif dari root), bukan `./` atau `public/...`.
11. **`width`/`height` tidak sesuai rasio** — gambar gepeng; pakai 4:3 (mis. 400×300) atau `h-48 w-auto` dengan viewBox.
12. **Memakai ilustrasi untuk ikon kecil** — pada 16-20 px detailnya hilang; gunakan Tabler Icons (`06-tabler-icons.md`).
13. **Beberapa instance inline dengan `<defs>`/`id` sama** — bila artwork punya gradien/clipPath ber-`id`, duplikat id di satu halaman; beri prefiks unik (contoh tabler yang saya lihat tidak memakai `<defs>`, tetapi cek file yang dipakai).
14. **`alt` diisi nama file / "illustration"** — gunakan teks deskriptif atau `alt=""` bila dekoratif.

## 10. Checklist

- [ ] Lisensi dicek: Basic (pribadi, PNG) atau Premium (SVG + komersial) — dan aset tidak dibagikan ke repo publik.
- [ ] File disalin ke `frontend/public/illustrations/{light,dark}/` dengan nama sesuai nama resmi.
- [ ] Dirender dengan `next/image` (otomatis unoptimized untuk `.svg`), `alt` benar.
- [ ] Varian warna dipilih sadar: file light/dark, atau inline `svg-css-variables` + override `--tblr-illustrations-primary`/`--tblr-illustrations-skin`.
- [ ] Dark mode shadcn (`.dark`) diuji — bukan hanya mengandalkan auto-dark.
- [ ] Komponen inline dikonversi ke camelCase dan lolos `tsc`.
- [ ] Ukuran 4:3, tidak gepeng; di mobile lebar ≤ 260 px.
- [ ] Teks status di sebelah ilustrasi ada (bukan hanya gambar), judul + penjelasan + satu CTA.

## 11. Referensi

- Halaman produk & galeri: https://tabler.io/illustrations
- Daftar 154 ilustrasi (Markdown): https://tabler.io/illustrations.md
- Dokumentasi (format, folder, customization, license): https://docs.tabler.io/illustrations
- Struktur paket: https://docs.tabler.io/illustrations/contents
- Customization (CSS variables): https://docs.tabler.io/illustrations/customization
- Lisensi: https://docs.tabler.io/illustrations/license
- Harga: https://tabler.io/pricing
