# System Design — DapoerDjawa

| Atribut | Keterangan |
| --- | --- |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Pemilik Usaha** | DapoerDjawa — UMKM Kue Kering, Balikpapan |
| **Cakupan** | Peran, modul fungsi bisnis, siklus pesanan, stok, promo, pembayaran, pengiriman, dan aturan non-fungsional |

---

## 1. Tujuan dan Ruang Lingkup

Sistem DapoerDjawa mengelola seluruh proses bisnis toko kue kering dari penelusuran katalog sampai pesanan diterima pembeli: pemesanan, pembayaran, pengiriman, ulasan, analitik penjualan, rekomendasi bundling FP-Growth, serta pengelolaan toko oleh Owner dan Admin.

---

## 2. Peran dan Hak Akses (RBAC)

| Peran | Kewenangan |
| --- | --- |
| `guest` | Melihat katalog, detail produk, ulasan, halaman konten/panduan/legal, rekomendasi bundling |
| `user` | Mengelola profil & buku alamat, keranjang, checkout, pembayaran, riwayat, invoice PDF, ulasan, pembatalan |
| `admin` | Memproses pesanan, membuat pengiriman Biteship, melacak paket, mengelola produk & varian |
| `owner` | Seluruh kewenangan admin + dashboard analitik, laporan PDF, FP-Growth, promo, banner, manajemen admin, audit log |

**Aturan akses:**
- Setiap permintaan terautentikasi memverifikasi JWT HttpOnly cookie, status aktif akun, verifikasi email, dan `token_version`.
- Peran dibaca dari data akun terbaru di database pada setiap permintaan (bukan mengandalkan klaim token).
- Data pelanggan (profil, alamat, keranjang, pesanan, ulasan) hanya dapat diakses pemiliknya.

---

## 3. Modul Fungsi Bisnis

| Modul | Fungsi Bisnis |
| --- | --- |
| **Akun & Keamanan** | Registrasi `@gmail.com` + OTP 6 digit, login/logout, refresh token rotasi, lupa/reset password, undangan admin, ubah password |
| **Profil & Alamat** | Data diri (nama, nomor HP Indonesia, alamat) & buku alamat dengan tepat satu alamat default |
| **Katalog** | Daftar produk, detail produk, varian ukuran, stok, ulasan, rekomendasi terkait |
| **Keranjang** | Tambah/ubah/hapus item, batas qty `1–999` & batas stok, lencana total kuantitas |
| **Promo** | Validasi kode, hitung diskon nominal/persentase (+ batas maksimal), klaim kuota atomik, pengembalian kuota |
| **Pesanan** | Buat `draft`, finalisasi (alamat, kurir, ongkir), riwayat & detail, invoice PDF, pembatalan, pengelolaan status Admin/Owner |
| **Pembayaran** | Midtrans Snap token, popup pembayaran, verifikasi webhook SHA-512 timing-safe, pemetaan status, pembatalan transaksi pending |
| **Pengiriman** | Buat pengiriman Biteship (kunci anti-ganda 5 menit), simpan resi, verifikasi webhook HMAC-SHA256, pelacakan resi |
| **Ulasan** | Rating `1–5` & komentar per produk per akun, balasan Admin/Owner, penghapusan oleh pemilik atau Admin/Owner |
| **Analitik** | KPI pendapatan/pesanan/produk/bundling, periode *Bulan Ini* / *Tahun Ini* / *Semua Waktu* + *Hari Ini* / *7 Hari* / *30 Hari*, produk terlaris, laporan PDF |
| **FP-Growth** | Analisis asosiasi dari maks 10.000 pesanan `delivered`, 8 langkah, maks 10 aturan, rekomendasi dua arah |
| **Pengaturan Toko** | Manajemen hero banner, kode promo, dan tim admin |
| **Audit** | Pencatatan aktivitas administratif (*fire-and-forget*), filter `entity_type`, pagination |

---

## 4. Siklus Hidup Pesanan

| Status | Masuk dari | Keluar ke |
| --- | --- | --- |
| `draft` | Pembuatan pesanan dari keranjang | `pending`, `cancelled` (termasuk otomatis > 30 menit) |
| `pending` | Finalisasi pesanan (total > 0) | `paid`, `cancelled` |
| `paid` | Pembayaran berhasil / total Rp0 | `shipped`, `delivered`, `cancelled`, `refunded` |
| `shipped` | Pengiriman dibuat (Biteship) | `delivered`, `returned` |
| `cancel_requested` | Pengajuan pembatalan oleh pembeli | `cancelled`, `paid` (ditolak) |
| `delivered` | Webhook pengiriman / aksi Admin | *(final)* |
| `cancelled` | Pembatalan / kedaluwarsa | *(final)* |
| `refunded` | Refund / chargeback | *(final)* |
| `returned` | Paket retur diterima toko | *(final)* |

---

## 5. Aturan Stok

- **Pencadangan:** Stok dikurangi atomik saat checkout; bila satu item gagal, seluruh transaksi dibatalkan.
- **Pengembalian:** Stok kembali saat `draft` kedaluwarsa/batal, `pending` batal/kedaluwarsa, `paid`/`cancel_requested` batal/di-refund, atau `shipped` diretur (`returned`).
- **Tidak dikembalikan:** Saat `delivered` atau refund dari `delivered`.
- **Keranjang:** Qty `1–999`; menurunkan qty selalu diperbolehkan walau stok sudah turun di bawah qty keranjang; menaikkan qty dibatasi stok.

---

## 6. Aturan Kode Promo

- Format kode: huruf kapital, angka, dan underscore (`^[A-Z0-9_]+$`), maks 50 karakter, unik.
- Tipe `nominal` (potongan langsung) atau `percentage` (`subtotal × nilai / 100`, dibulatkan, dibatasi `max_discount` bila diisi); diskon tidak melebihi subtotal.
- Syarat: aktif, dalam rentang `start_date`–`end_date`, kuota belum habis, memenuhi `min_order_value`.
- Klaim kuota atomik saat checkout; pengembalian kuota idempoten (`used_count > 0`). Maksimal 1 kode promo per pesanan.

---

## 7. Alur Pembayaran

1. Pesanan `pending` milik pelanggan dengan `grand_total > 0` meminta token Midtrans Snap.
2. Pelanggan membayar melalui popup Midtrans Snap.
3. Webhook Midtrans diverifikasi: SHA-512 (`order_id + status_code + gross_amount + server_key`) secara timing-safe + pencocokan nominal + cek status terminal.
4. Pemetaan status: `capture+accept` / `settlement` → `paid`; `capture+deny` / `cancel` / `deny` / `expire` → `cancelled`; `refund` / `chargeback` → `refunded`; `partial_refund` & `partial_chargeback` hanya dicatat.
5. Format metode bayar: `bank_transfer` + VA bank → `"{BANK} Virtual Account"`; `echannel` → `"Mandiri Bill Payment"`.
6. Total Rp0 (promo 100%) langsung `paid` dengan metode `"Promo (Gratis)"` tanpa Midtrans.
7. Mode simulasi lokal (`PAYMENT_PROVIDER=mock`): popup simulasi lokal (`settlement`, `pending`, `expire`, `cancel`, `refund`).

---

## 8. Alur Pengiriman

1. Khusus pesanan `paid` yang belum memiliki ID pengiriman dengan data alamat & kurir lengkap.
2. Permintaan dikunci 5 menit (anti-ganda); kunci dilepas jika permintaan ke Biteship gagal.
3. Paket dikirim ke Biteship dengan asal Balikpapan, tujuan, referensi invoice, nilai barang (`total - ongkir`), berat & dimensi (fallback `340 g / 19×19×10 cm`).
4. ID Biteship & nomor resi disimpan, status → `shipped`, audit `create_shipment`.
5. Webhook Biteship diverifikasi HMAC-SHA256 (atau verifikasi ulang via API jika secret kosong). `return_in_transit` tetap `shipped`; `cancelled`/`returned` mengembalikan stok & kuota promo.
6. Mode simulasi lokal (`SHIPPING_PROVIDER=mock`): resi lokal, kemajuan status, dan riwayat pelacakan lokal.

---

## 9. Layanan Mitra & Aturan Non-Fungsional

- **Layanan Mitra:** Midtrans (Snap & webhook), Biteship (area, tarif, order, tracking, webhook), Email (Mailpit / console fallback).
- **Domain email pendaftaran:** `@gmail.com`.
- **Kurir didukung:** JNE, J&T, SiCepat, AnterAja, Ninja (serta alias IDE, POS, TIKI, Wahana).
- **Keamanan:** `bcrypt` password, hash token & OTP, pencabutan sesi & SSE saat ganti role/password, optimistic locking untuk transisi status.
- **Rate limit:** Rekomendasi bundling `30 req/60 detik`; FP-Growth `3 req/60 detik`; global `300 req/60 detik`.
- **Masa berlaku:** OTP `10 menit` (cooldown kirim ulang `60 detik`), token reset `30 menit`, undangan admin `48 jam`, draft pesanan `30 menit`, kunci pengiriman `5 menit`, access token `15 menit`, refresh token `7 hari`.
