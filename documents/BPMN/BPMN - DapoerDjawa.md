# BPMN — Model Proses Bisnis DapoerDjawa

| Atribut | Keterangan |
| --- | --- |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Pemilik Usaha** | DapoerDjawa — UMKM Kue Kering, Balikpapan |
| **Cakupan** | 10 Proses Bisnis Utama (§6.1 s.d. §6.10) |
| **Diagram Camunda** | [BPMN Camunda.bpmn](./BPMN%20Camunda.bpmn) |

---

## Daftar Isi

1. [6.1 Proses Pemesanan](#61-proses-pemesanan)
2. [6.2 Proses Pembayaran](#62-proses-pembayaran)
3. [6.3 Proses Pengiriman](#63-proses-pengiriman)
4. [6.4 Proses Analisis FP-Growth](#64-proses-analisis-fp-growth)
5. [6.5 Proses Manajemen Produk](#65-proses-manajemen-produk)
6. [6.6 Proses Registrasi dan Autentikasi](#66-proses-registrasi-dan-autentikasi)
7. [6.7 Proses Ulasan dan Rating](#67-proses-ulasan-dan-rating)
8. [6.8 Proses Pembatalan dan Refund](#68-proses-pembatalan-dan-refund)
9. [6.9 Proses Manajemen Promo dan Banner](#69-proses-manajemen-promo-dan-banner)
10. [6.10 Proses Manajemen Admin dan Audit](#610-proses-manajemen-admin-dan-audit)

---

## 6.1 Proses Pemesanan

**Aktor:** Pembeli, Sistem

1. **[START]** Pembeli membuka halaman produk.
2. Pembeli memilih varian ukuran (`300gr` atau `500gr`) dan menentukan jumlah (`qty`).
3. **[GATEWAY] Jumlah valid (`1–999` dan `<= stok`)?**
   - **Tidak:** Sistem menolak dengan pesan stok tidak mencukupi / batas jumlah → pembeli mengubah jumlah.
   - **Ya:** Lanjut.
4. Pembeli klik **"Tambah ke Keranjang"**. Sistem menyimpan item atau menambahkan jumlah bila varian sudah ada di keranjang.
5. **[GATEWAY] Pembeli ingin checkout?**
   - **Tidak:** Kembali belanja (`[END] Lanjut belanja`).
   - **Ya:** Buka halaman keranjang.
6. **[GATEWAY] Memakai kode promo?**
   - **Ya:** Sistem memvalidasi kode (aktif, periode, kuota, minimal belanja) dan menghitung diskon (nominal atau persentase dengan batas maksimal, tidak melebihi subtotal).
   - **Tidak:** Lanjut tanpa diskon.
7. Pembeli klik **"Buat Pesanan"**. Sistem memproses dalam satu transaksi atomik:
   - Mengambil item keranjang terkini (tolak jika kosong).
   - Mencadangkan stok tiap varian secara atomik (jika satu gagal, semua dibatalkan).
   - Mengklaim 1 kuota promo secara atomik jika dipakai.
   - Membuat invoice unik `INV-{waktu}-{8 karakter heksadesimal}`.
   - Menyimpan pesanan `draft` beserta snapshot item, lalu menghapus item keranjang.
8. **[END]** Pesanan `draft` berhasil dibuat.

> **Aturan tambahan:** Draft yang tidak difinalisasi dalam **30 menit** dibatalkan otomatis (dicek tiap 5 menit, maks 50 pesanan per putaran): status → `cancelled`, stok & kuota promo dikembalikan.

---

## 6.2 Proses Pembayaran

**Aktor:** Pembeli, Sistem, Midtrans

1. **[START]** Pembeli membuka halaman pembayaran dengan `order_id` (`draft` / `pending`).
2. Pembeli memilih alamat dari buku alamat dan memilih kurir (JNE, J&T, SiCepat, AnterAja, Ninja) beserta tarif dari Biteship, lalu klik **"Bayar Sekarang"**.
3. Sistem memfinalisasi pesanan:
   - Validasi kepemilikan, status `draft`/`pending`, dan kelengkapan alamat/kurir.
   - Hitung berat (`berat varian` bawaan 340 g × qty + kardus 100 g + bubble 30 g/toples) & dimensi (maks 2 lapis, jarak 1 cm, padding 4 cm).
   - Cek ulang tarif resmi Biteship (toleransi selisih maks Rp1).
   - Hitung total akhir `= max(0, subtotal - diskon + ongkir)`.
4. **[GATEWAY] Total akhir = Rp0 (promo 100%)?**
   - **Ya:** Status langsung `paid` dengan metode `"Promo (Gratis)"` tanpa Midtrans → **[END]**.
   - **Tidak:** Status `pending` (jika sebelumnya `pending` dengan total berbeda, transaksi Midtrans lama wajib dibatalkan terlebih dahulu), lalu minta token **Midtrans Snap**.
5. Popup Midtrans Snap muncul; pembeli memilih metode bayar (VA, e-wallet, QRIS, kartu, dll.) dan membayar.
6. Midtrans mengirim notifikasi webhook. Sistem memverifikasi tanda tangan **SHA-512** (timing-safe) dan mencocokkan nominal.
7. **[GATEWAY] Hasil status transaksi Midtrans:**
   - **settlement / capture + accept:** Status → `paid`, catat metode pembayaran (`"{BANK} Virtual Account"` untuk `bank_transfer` + VA, `"Mandiri Bill Payment"` untuk `echannel`). Stok tidak dikurangi ulang.
   - **expire / cancel / deny / capture + deny:** Jika `pending`, status → `cancelled`, stok & kuota promo dikembalikan.
   - **refund / chargeback:** Status → `refunded`. Stok & promo dikembalikan hanya bila status sebelumnya `paid` atau `cancel_requested` (bukan `delivered`). Notifikasi `partial_refund` & `partial_chargeback` hanya dicatat tanpa mengubah status.
8. **[END]** Proses pembayaran selesai.

---

## 6.3 Proses Pengiriman

**Aktor:** Admin/Owner, Sistem, Biteship

1. **[START]** Pesanan berstatus `paid` muncul di dashboard tab Pesanan; Admin/Owner klik **"Atur Pengiriman"**.
2. Sistem memvalidasi kelayakan (`paid`, belum ada ID pengiriman, data & kurir lengkap) lalu mengunci permintaan pengiriman (**5 menit** anti-ganda).
3. Sistem mengirim data paket ke **Biteship** (asal Balikpapan, tujuan, kurir, invoice, nilai barang, berat & dimensi; fallback `340 g / 19×19×10 cm`).
4. **[GATEWAY] Biteship berhasil mengembalikan ID pengiriman & nomor resi?**
   - **Tidak:** Lepas kunci, kembalikan pesan galat; pesanan tetap `paid` → **[END]**.
   - **Ya:** Simpan ID pengiriman & resi, ubah status ke `shipped`, catat audit log `create_shipment`.
5. **[GATEWAY] Notifikasi webhook Biteship (HMAC-SHA256 valid) diterima?**
   - **Tidak:** Pembeli/Admin melacak manual memakai nomor resi (hasil `delivered` menandai pesanan selesai di tab Pesanan).
   - **Ya:** Pemetaan status:
     - `confirmed` / `allocated` / `picking_up` / `picked` / `dropping_off` / `on_hold` / `in_transit` / `return_in_transit` → `shipped`
     - `delivered` → `delivered`
     - `cancelled` / `rejected` → `cancelled` (kembalikan stok & kuota promo)
     - `returned` → `returned` (kembalikan stok & kuota promo)
6. **[END]** Pesanan selesai sesuai status akhir.

---

## 6.4 Proses Analisis FP-Growth

**Aktor:** Owner, Sistem

1. **[START]** Owner membuka tab Ringkasan → panel **"Rekomendasi Bundling"**.
2. Owner mengatur `minSupport` (`1%–50%`, bawaan `3%`) dan `minConfidence` (`10%–100%`, bawaan `50%`) lalu klik **"Jalankan FP-Growth"**.
3. Sistem memvalidasi parameter & rate limit (`3 permintaan / 60 detik`, khusus Owner). Nilai di luar rentang ditolak.
4. Sistem mengambil maksimal **10.000 pesanan `delivered` terbaru**.
5. **[GATEWAY] Ada pesanan `delivered`?**
   - **Tidak:** Hapus aturan lama & cache, kembalikan pesan belum ada transaksi selesai → **[END]**.
   - **Ya:** Jalankan **8 langkah FP-Growth** (frekuensi item, saring frequent items, urutkan transaksi, bangun FP-Tree, header table, conditional pattern base 2 & 3 itemset, frequent itemsets, bentuk aturan dengan `lift > 1.0`).
6. Saring maks **10 aturan** (hingga 5 aturan 3-itemset + sisanya 2-itemset, urut confidence → lift → support), ganti seluruh aturan lama secara atomik (`batch_id`), dan bersihkan cache.
7. Owner melihat visualisasi 8 langkah & kartu bundling; rekomendasi aktif di halaman produk (maks 6) & keranjang (maks 6, publik, rate limit `30/60 detik`, pencocokan dua arah).
8. **[END]** Aturan tersimpan & rekomendasi aktif.

---

## 6.5 Proses Manajemen Produk

**Aktor:** Admin, Owner, Sistem

1. **[START]** Admin/Owner membuka tab **Katalog Produk** di dashboard.
2. **[GATEWAY] Pilih aksi:**
   - **Tambah:** Isi form produk & varian + unggah hingga 3 foto (produk baru wajib foto utama & foto detail). Sistem validasi duplikat nama/ukuran (case-insensitive), buat slug otomatis, simpan, catat audit `create_product`.
   - **Edit:** Ubah data/stok/foto. Tolak duplikat & URL tidak valid, abaikan foto utama `null`, bersihkan foto lama yang tidak dipakai, catat audit `update_product`.
   - **Hapus:** Konfirmasi dialog → hapus varian (serta produk induk bila varian terakhir), bersihkan file foto lokal, catat audit `delete_product`.
3. **[END]** Perubahan produk tersimpan.

---

## 6.6 Proses Registrasi dan Autentikasi

**Aktor:** Pengguna, Owner (pengundang), Sistem

1. **[START]** Pengguna membuka halaman masuk, daftar, lupa password, atau undangan admin.
2. **[GATEWAY] Pilih alur:**
   - **Registrasi Email:** Isi nama (maks 100), email `@gmail.com`, password min 8 karakter. Sistem tolak non-`@gmail.com` & akun terverifikasi; akun belum verifikasi tidak diubah nama/password-nya (hanya kirim ulang OTP). Kirim OTP 6 digit (berlaku 10 menit, jeda kirim ulang 60 detik, maks 5 salah). Verifikasi atomik → terbitkan sesi → beranda.
   - **Login Email:** Verifikasi akun aktif, password (`bcrypt`), & email terverifikasi → terbitkan access token (15 menit) + refresh token rotasi (7 hari).
   - **Lupa Password:** Kirim tautan reset (berlaku 30 menit, respons umum tanpa membocorkan email) → atur password baru → cabut seluruh sesi lama → login ulang.
   - **Undangan Admin (`/invite`):** Penerima membuka tautan undangan (berlaku 48 jam) → atur password → email otomatis terverifikasi & sesi admin diterbitkan.
3. **[END]** Pengguna terautentikasi.

---

## 6.7 Proses Ulasan dan Rating

**Aktor:** Pembeli, Admin, Owner, Sistem

1. **[START]** Pembeli membuka halaman detail produk.
2. Pembeli mengisi rating (`1–5` bintang) dan komentar (`3–1000` karakter), opsional memilih varian.
3. **[GATEWAY] Sudah pernah mengulas produk ini?**
   - **Ya:** Sistem menolak (`409 Conflict`).
   - **Tidak:** Simpan ulasan unik per `(produk_id, user_id)` dan tampilkan di halaman produk.
4. **[GATEWAY] Tindak lanjut:**
   - **Admin/Owner** dapat membalas ulasan (`1–1000` karakter) atau menghapus ulasan.
   - **Pemilik ulasan** dapat menghapus ulasannya sendiri.
5. **[END]** Proses ulasan selesai.

---

## 6.8 Proses Pembatalan dan Refund

**Aktor:** Pembeli, Admin, Owner, Sistem

1. **[START]** Permintaan pembatalan / perubahan status diterima.
2. **[GATEWAY] Aktor & status:**
   - **Pembeli (`draft` / `pending`):** Klik *"Batalkan Pesanan"* → status `cancelled`, kembalikan stok & kuota promo, upayakan pembatalan transaksi Midtrans (best-effort untuk `pending`).
   - **Pembeli (`paid`):** Klik *"Ajukan Pembatalan"* → status `cancel_requested` menunggu Admin/Owner.
   - **Admin/Owner:** Memproses transisi yang diizinkan:
     - `draft` → `pending`, `cancelled`
     - `pending` → `paid`, `cancelled`
     - `paid` → `shipped`, `delivered`, `cancelled`, `refunded`
     - `shipped` → `delivered`, `returned`
     - `cancel_requested` → `cancelled` (setuju), `paid` (tolak)
     - Status final (`delivered`, `cancelled`, `refunded`, `returned`) terkunci. Perubahan ke `cancelled`/`refunded` (dari `draft`/`pending`/`paid`/`cancel_requested`) atau `returned` (dari `shipped`) mengembalikan stok & promo secara atomik dan dicatat di audit log.
   - **Timer Sistem:** Penjadwal tiap 5 menit membatalkan otomatis maks 50 pesanan `draft` yang berumur > 30 menit beserta pengembalian stok & promo.
3. **[END]** Status akhir tersimpan.

> **Catatan:** Pengembalian dana (refund) dilakukan manual oleh Owner di luar sistem; sistem mencatat status `refunded`.

---

## 6.9 Proses Manajemen Promo dan Banner

**Aktor:** Owner, Sistem

1. **[START]** Owner membuka tab **Pengaturan Toko**.
2. **[GATEWAY] Bagian yang dikelola:**
   - **Hero Banner:** Tambah (CTA default `"Belanja Sekarang"`), Edit (hapus gambar lama), atau Hapus banner → audit `create_banner` / `update_banner` / `delete_banner`. Banner aktif tampil di hero carousel beranda sesuai `sort_order`.
   - **Kode Promo:** Tambah (kode kapital/angka/underscore maks 50, tipe `nominal`/`percentage`, nilai `1–999.999.999`, maks diskon, min belanja, kuota, periode, aktif), Edit, atau Hapus → audit `create_promo` / `update_promo` / `delete_promo`.
3. **[END]** Perubahan tersimpan & tercatat di audit log.

---

## 6.10 Proses Manajemen Admin dan Audit

**Aktor:** Owner, Sistem

1. **[START]** Owner membuka tab **Pengaturan > Admin** atau **Log Aktivitas**.
2. **[GATEWAY] Bagian yang diakses:**
   - **Manajemen Admin:**
     - *Undang Admin:* Email baru → akun belum verifikasi + link undangan 48 jam (`/invite`); user belum verifikasi → promosi + link undangan; user terverifikasi → langsung promosi. Audit `create_admin`.
     - *Ubah Nama:* Ubah nama admin/owner → audit `update_admin_name`.
     - *Ubah Role (`admin` ↔ `user`):* Tidak boleh ubah diri sendiri atau owner; cabut seluruh sesi, naikkan `token_version`, putus koneksi SSE → audit `create_admin` / `delete_admin`.
   - **Audit Log:** Lihat tabel 5 kolom (*Waktu, Pengguna, Aksi, Entitas, Detail*) dengan filter `entity_type` (`semua`, `order`, `product`, `admin`, `promo`, `banner`) dan pagination (API bawaan 50/maks 100; UI 20/halaman). Pencatatan bersifat *fire-and-forget*.
3. **[END]** Selesai.
