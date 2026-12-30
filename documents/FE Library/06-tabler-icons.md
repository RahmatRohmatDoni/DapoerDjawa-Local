# Tabler Icons — Catatan Library

VERSI      1.0
TANGGAL    28 Desember 2026
PROYEK     E:\UAS (frontend Next.js 16.5.3, React 19.3.1, TypeScript 5, shadcn/ui)
PAKET      @tabler/icons-react 3.62.0 (7056 komponen ikon, 1376 varian Filled), dependensi @tabler/icons 3.62.0, peer react >= 16
DIVERIFIKASI  `CartButton`, `RatingStars`, `ShippingBadge` di catatan ini lolos `tsc --noEmit` strict; markup SVG dan `data-icon`/`title` dicek dengan `renderToStaticMarkup` (React 19 + Node 24.14.1) di E:\HermesAgent\cache\scratch\fe-notes-probe; seluruh nama ikon di §5 dan jumlah 7056/1376 dihitung dari `dist/tabler-icons-react.d.ts`

Tabler Icons adalah 7056 ikon SVG gratis di bawah lisensi MIT, digambar pada grid 24×24 dengan stroke 2px, tersedia dalam gaya outline dan filled. Paket React-nya (`@tabler/icons-react`) mengekspor setiap ikon sebagai komponen terpisah dan bertanda `sideEffects: false`, jadi hanya ikon yang di-import yang ikut ke bundle. Ini ikon pengganti/pendamping `lucide-react` yang ikut terpasang oleh shadcn — pilih satu sebagai standar UI supaya gaya garis konsisten.

## 1. Instalasi

```bash
cd E:/UAS/frontend
npm i @tabler/icons-react@3.62.0
```

Tidak butuh konfigurasi tambahan, tidak ada CSS yang perlu diimport, tidak butuh provider. Ikon mewarisi warna teks (`currentColor`) sehingga otomatis mengikuti dark mode.

Catatan: shadcn `init` sudah memasang `lucide-react` (ikon bawaan komponen shadcn). Memakai Tabler untuk ikon custom sambil membiarkan ikon internal komponen shadcn tetap Lucide adalah pilihan yang wajar; yang buruk adalah mencampur keduanya untuk hal yang setara di satu toolbar.

## 2. API

```tsx
import { IconShoppingCart } from "@tabler/icons-react";

<IconShoppingCart />                                   // 24px, stroke 2, currentColor
<IconShoppingCart size={20} stroke={1.5} className="text-muted-foreground" />
```

Props yang didukung (dari `IconProps` di `dist/tabler-icons-react.d.ts`):

| Prop | Tipe | Bawaan | Keterangan |
|---|---|---|---|
| `size` | `number \| string` | `24` | diteruskan jadi `width`/`height` pada `<svg>` |
| `stroke` | `number \| string` | `2` | menjadi `stroke-width` (bukan atribut `stroke` warna) |
| `color` | `string` | `currentColor` | bila diisi, menulis `stroke` **dan** `color` ke `<svg>` |
| `title` | `string` | – | dirender sebagai `<title>` di dalam SVG (nama yang dibacakan screen reader) |
| `className`, `aria-hidden`, `data-*`, `onClick`, dll. | props SVG | – | `IconProps` memperluas props `<svg>` (kecuali `stroke` diganti) |

Markup hasil render default (terverifikasi):

```html
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
     fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
     stroke-linejoin="round" class="tabler-icon tabler-icon-shopping-cart">
  <path d="M4 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"></path>
  ...
</svg>
```

Kelas bawaan selalu `tabler-icon tabler-icon-<nama-kebab>`; `className` ditambahkan setelahnya. Dengan `color="#b45309"` hasilnya `stroke="#b45309" ... color="#b45309"` — karena itu lebih baik mewarnai lewat `className="text-..."` agar token dark mode tetap bekerja.

- **Varian filled**: namanya berakhiran `Filled`, mis. `IconStarFilled`, `IconHeartFilled` (1376 komponen). Cocok untuk status terpilih (bintang rating, tombol favorit) — bukan pengganti outline untuk semua tempat.
- **Deep import** (terverifikasi, jalur `@tabler/icons-react/icons/*` ada di `exports`):

```tsx
import IconHeart from "@tabler/icons-react/icons/IconHeart";
```

  Gunanya: index utama adalah satu file ESM berisi semua 7056 ekspor (545 KB di 3.62.0); deep import hanya memuat satu file ikon (1 KB untuk `IconHeart.mjs`) — berguna untuk komponen lazy-load atau build tool yang lambat memproses file index besar. Fungsinya sama, default export.

## 3. Integrasi dengan komponen shadcn

Di `button.tsx` hasil generate shadcn CLI 4.24.1 (base radix, preset nova) ukuran tombol memakai selektor `has-data-[icon=inline-end]:pr-2` dan `has-data-[icon=inline-start]:pl-2`. Artinya shadcn "tahu" ikon lewat atribut `data-icon`; atribut itu diteruskan oleh komponen Tabler ke `<svg>` (terverifikasi).

```tsx
"use client";

import { IconShoppingCart } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";

export function CartButton({ count }: { count: number }) {
  return (
    <Button variant="ghost" size="icon" aria-label={`Keranjang, ${count} item`}>
      <IconShoppingCart size={20} stroke={1.5} aria-hidden="true" />
      {count > 0 && <span className="text-xs">{count}</span>}
    </Button>
  );
}
```

Untuk tombol berteks dengan ikon di kanan: `<IconArrowRight size={16} data-icon="inline-end" aria-hidden="true" />`.

Aturan proyek:

- Ikon di dalam komponen yang punya handler (`onClick`, `useState`) → file wajib `"use client"`.
- Ikon dekoratif → `aria-hidden="true"`; tombol ikon tanpa teks → `aria-label` di tombol (contoh di atas).
- Ikon yang bermakna sendiri (status stok) → jangan hanya ikon; UI Design meminta teks status eksplisit ("Tersedia", "Stok Terbatas", "Habis").
- Ikon di dalam teks (breadcrumb, badge) → `size={14}`–`size={16}`, `stroke={1.5}`.
- Jangan mewarnai ikon dengan `color` prop; pakai `className` berbasis token (`text-primary`, `text-destructive`, `text-muted-foreground`).

## 4. Ukuran dan stroke yang dipakai

| Konteks | `size` | `stroke` | Contoh |
|---|---|---|---|
| Ikon di dalam teks / badge / tabel | 14-16 | 1.5-2 | breadcrumb, status pesanan, rating bintang |
| Tombol ikon, input, navbar | 18-20 | 1.5-2 | keranjang, mata password, menu mobile |
| Aksi utama, kartu ringkasan dashboard | 20-24 | 2 | kartu KPI, tombol "Tambah ke Keranjang" |
| Empty state / heading kartu | 32-48 | 1.5 | ikon di atas teks "Belum ada pesanan" |
| Spinner | 16-20 | 2 | `IconLoader2` + `className="animate-spin"` |

Memperkecil `size` tanpa menurunkan `stroke` membuat garis terlihat tebal; untuk ikon 14-16 biasanya `stroke={1.5}` lebih rapi.

## 5. Peta ikon untuk halaman DapoerDjawa

Semua nama di bawah dicek ada di `dist/tabler-icons-react.d.ts` versi 3.62.0. Nama komponen = nama kebab di tabler.io/icons diubah ke PascalCase dengan awalan `Icon` (`shopping-cart` → `IconShoppingCart`).

| Area | Ikon |
|---|---|
| Navbar & navigasi | `IconMenu2`, `IconShoppingCart`, `IconUser`, `IconLayoutDashboard`, `IconSearch`, `IconChevronDown`, `IconChevronLeft`, `IconChevronRight`, `IconChevronUp`, `IconX`, `IconArrowLeft`, `IconArrowUp`, `IconLogout`, `IconLayoutGrid`, `IconListDetails` |
| Register / login / password | `IconMail`, `IconLock`, `IconKey`, `IconEye`, `IconEyeOff`, `IconShieldCheck`, `IconBell` |
| Katalog & produk | `IconCake`, `IconCookie`, `IconChefHat`, `IconStar`, `IconStarFilled`, `IconHeart`, `IconPhoto`, `IconPackages`, `IconWeight`, `IconRulerMeasure`, `IconShare`, `IconCopy`, `IconExternalLink`, `IconCheck` |
| Keranjang | `IconShoppingCartPlus`, `IconShoppingCartX`, `IconShoppingBag`, `IconBasket`, `IconPlus`, `IconMinus`, `IconTrash`, `IconTicket`, `IconRosetteDiscountCheck` |
| Checkout & pembayaran | `IconMapPin`, `IconMapPins`, `IconTruckDelivery`, `IconTruck`, `IconCreditCard`, `IconBuildingBank`, `IconWallet`, `IconCash`, `IconCashBanknote`, `IconQrcode`, `IconReceipt` |
| Pesanan | `IconFileInvoice`, `IconPackage`, `IconPackageExport`, `IconTruckReturn`, `IconClock`, `IconCircleCheck`, `IconCircleX`, `IconHistory`, `IconDownload`, `IconRefresh` |
| Dashboard Owner/Admin | `IconChartBar`, `IconChartPie`, `IconTrendingUp`, `IconUsers`, `IconUserCircle`, `IconSettings`, `IconFlag`, `IconSpeakerphone`, `IconFilter`, `IconPencil`, `IconPlus`, `IconTrash`, `IconDatabase`, `IconSparkles`, `IconSelector`, `IconCategory` |
| Status & umpan balik | `IconLoader2`, `IconAlertTriangle`, `IconInfoCircle`, `IconCircleCheck`, `IconCircleX`, `IconCirclePlus`, `IconShoppingCart`, `IconHeart` |
| Sosial / kontak | `IconBrandWhatsapp`, `IconBrandInstagram`, `IconBrandGoogle` |

## 6. Bundle

- Import bernama dari root (`import { IconX } from "@tabler/icons-react"`) sudah tree-shakeable; `sideEffects: false` dan setiap ikon adalah file `.mjs` terpisah.
- Hindari `import * as TablerIcons from "@tabler/icons-react"` lalu mengakses `TablerIcons[nama]` — semua 7056 ikon ikut ke bundel dan tipe ikut membengkak.
- Untuk ikon yang namanya dinamis (mis. dari konfigurasi menu), simpan sebagai komponen di map, bukan string:

```tsx
import { IconLayoutDashboard, IconShoppingCart, type TablerIcon } from "@tabler/icons-react";

const menuIcons: Record<string, TablerIcon> = {
  dashboard: IconLayoutDashboard,
  cart: IconShoppingCart,
};
```

  Tipe `TablerIcon` diekspor paket (`ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>`).
- Untuk memilih ikon: cari di https://tabler.io/icons (ada kategori E-commerce 230 ikon, Food 98, Map 297, System 750 — cocok untuk proyek ini).

## 7. Kesalahan yang sering terjadi

1. **Salah nama komponen** — `IconShoppingCart` bukan `ShoppingCart` atau `IconCart`. Salin nama kebab dari tabler.io/icons lalu PascalCase; cek cepat: `grep "declare const IconNama:" node_modules/@tabler/icons-react/dist/tabler-icons-react.d.ts`.
2. **`import * as` untuk ikon dinamis** — bundle membengkak; pakai map komponen (contoh di §6) atau `@tabler/icons-react/dynamic-imports`.
3. **Mewarnai dengan prop `color`** — menulis warna hex langsung ke atribut SVG; di dark mode ikon tetap terang. Pakai `className="text-..."` dan biarkan `currentColor`.
4. **Mengira `stroke` adalah warna** — di API ini `stroke` = `stroke-width` (angka). Warna diatur lewat `color`/`className`.
5. **`stroke` terlalu tebal pada ikon kecil** — `size={14}` dengan stroke bawaan 2 terlihat berat; turunkan ke 1.5.
6. **Lupa `aria-hidden` pada ikon dekoratif** — screen reader membacakan glyph; tambahkan `aria-hidden="true"`, dan `aria-label` pada tombol ikon.
7. **Mengandalkan ikon untuk status** — badge stok hijau saja tanpa teks melanggar UI Design (3 status teks); ikon pendamping, bukan pengganti.
8. **Ikon di komponen server yang butuh onClick** — handler tidak boleh dikirim dari Server Component; jadikan komponen kecil `"use client"` (contoh `CartButton`).
9. **Menukar ikon Filled dengan outline tanpa alasan** — `IconStarFilled` untuk bintang terisi, `IconStar` untuk kosong (pola rating 1-5); jangan `IconStarFilled` untuk semua.
10. **Menyalin SVG mentah dari tabler.io/icons lalu memakai atribut kebab** — di JSX harus camelCase (`stroke-width` → `strokeWidth`); jauh lebih aman memakai komponen `@tabler/icons-react`.
11. **Dua set ikon untuk hal yang sama** — Tabler + Lucide dalam satu toolbar membuat ketebalan garis dan sudut berbeda; pilih satu untuk ikon UI, Lucide hanya untuk internal shadcn.
12. **Ikon sebagai gambar ilustrasi** — ikon 24×24 tidak dirancang untuk empty state besar; pakai Tabler Illustrations (lihat `07-tabler-illustrations.md`).

## 8. Checklist

- [ ] `@tabler/icons-react@3.62.0` terpasang; tidak ada import `* as` di komponen.
- [ ] Semua ikon dekoratif `aria-hidden="true"`; tombol ikon punya `aria-label`.
- [ ] Warna ikon lewat `className` token, bukan prop `color`.
- [ ] Ukuran/stroke konsisten (tabel §4); `data-icon` dipakai pada tombol shadcn.
- [ ] Nama komponen dicek terhadap `dist/tabler-icons-react.d.ts` sebelum dipakai.
- [ ] Satu set ikon dipilih untuk UI (Tabler atau Lucide, bukan campur untuk hal setara).

## 9. Referensi

- Galeri & pencarian ikon: https://tabler.io/icons
- Dokumentasi ikon: https://docs.tabler.io/icons
- Paket React: https://docs.tabler.io/icons/libraries/react
- Repo & lisensi MIT: https://github.com/tabler/tabler-icons
- npm: https://www.npmjs.com/package/@tabler/icons-react
