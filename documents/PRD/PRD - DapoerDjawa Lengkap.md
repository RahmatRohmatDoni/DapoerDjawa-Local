# PRD — DapoerDjawa Lengkap (PRD-001 s.d. PRD-024)

| Atribut | Keterangan |
| --- | --- |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Pemilik Usaha** | DapoerDjawa — UMKM Kue Kering, Balikpapan |
| **Cakupan** | 24 Product Requirements Document (PRD-001 s.d. PRD-024) |

## Ringkasan Umum

DapoerDjawa adalah platform e-commerce kue kering rumahan di Balikpapan dengan empat peran pengguna (**guest**, **user**, **admin**, dan **owner**). Pembayaran menggunakan **Midtrans Snap**, pengiriman menggunakan **Biteship**, dan tersedia mode simulasi lokal (**mock**) untuk demonstrasi offline.

## Peran & Hak Akses

| Peran | Keterangan | Kewenangan Utama |
| --- | --- | --- |
| `guest` | Pengunjung (belum masuk) | Melihat katalog, detail produk, ulasan, halaman konten, dan rekomendasi bundling |
| `user` | Pelanggan terdaftar & terverifikasi | Mengelola profil/alamat, keranjang, checkout, pembayaran, riwayat, ulasan, pembatalan |
| `admin` | Staf operasional | Memproses pesanan, membuat pengiriman, melacak paket, mengelola produk & varian |
| `owner` | Pemilik usaha | Semua kewenangan admin + dashboard analitik, FP-Growth, promo, banner, manajemen admin, audit log |

## Siklus Status Pesanan

| Status | Arti | Transisi Berikutnya |
| --- | --- | --- |
| `draft` | Pesanan dibuat, menunggu finalisasi | `pending`, `cancelled` (otomatis setelah 30 menit) |
| `pending` | Total final, menunggu pembayaran | `paid`, `cancelled` |
| `paid` | Pembayaran diterima / gratis (promo 100%) | `shipped`, `delivered`, `cancelled`, `refunded` |
| `shipped` | Sudah diserahkan ke kurir | `delivered`, `returned` |
| `cancel_requested` | Pengajuan pembatalan pesanan `paid` | `cancelled`, `paid` (ditolak) |
| `delivered` | Paket diterima pembeli (**final**) | — |
| `cancelled` | Pesanan dibatalkan (**final**) | — |
| `refunded` | Dana dikembalikan (**final**) | — |
| `returned` | Paket retur diterima toko (**final**) | — |

## Daftar PRD Per Fitur

| Kode | Fitur | File Terpisah |
| --- | --- | --- |
| `PRD-001` | Registrasi dan Verifikasi Akun | [PRD-001-registrasi-verifikasi-akun.md](./PRD-001-registrasi-verifikasi-akun.md) |
| `PRD-002` | Login, Logout, dan Keamanan Sesi | [PRD-002-login-logout-keamanan-sesi.md](./PRD-002-login-logout-keamanan-sesi.md) |
| `PRD-003` | Lupa dan Reset Password | [PRD-003-lupa-reset-password.md](./PRD-003-lupa-reset-password.md) |
| `PRD-004` | Profil dan Buku Alamat | [PRD-004-profil-buku-alamat.md](./PRD-004-profil-buku-alamat.md) |
| `PRD-005` | Katalog dan Detail Produk | [PRD-005-katalog-detail-produk.md](./PRD-005-katalog-detail-produk.md) |
| `PRD-006` | Keranjang Belanja | [PRD-006-keranjang-belanja.md](./PRD-006-keranjang-belanja.md) |
| `PRD-007` | Kode Promo dan Diskon | [PRD-007-kode-promo-diskon.md](./PRD-007-kode-promo-diskon.md) |
| `PRD-008` | Checkout dan Finalisasi Pesanan | [PRD-008-checkout-finalisasi-pesanan.md](./PRD-008-checkout-finalisasi-pesanan.md) |
| `PRD-009` | Pembayaran Midtrans | [PRD-009-pembayaran-midtrans.md](./PRD-009-pembayaran-midtrans.md) |
| `PRD-010` | Pengiriman dan Pelacakan Biteship | [PRD-010-pengiriman-pelacakan-biteship.md](./PRD-010-pengiriman-pelacakan-biteship.md) |
| `PRD-011` | Riwayat Pesanan dan Invoice PDF | [PRD-011-riwayat-pesanan-invoice-pdf.md](./PRD-011-riwayat-pesanan-invoice-pdf.md) |
| `PRD-012` | Pembatalan Pesanan | [PRD-012-pembatalan-pesanan.md](./PRD-012-pembatalan-pesanan.md) |
| `PRD-013` | Ulasan dan Rating Produk | [PRD-013-ulasan-rating-produk.md](./PRD-013-ulasan-rating-produk.md) |
| `PRD-014` | Rekomendasi Bundling FP-Growth di Storefront | [PRD-014-rekomendasi-bundling-fpgrowth-storefront.md](./PRD-014-rekomendasi-bundling-fpgrowth-storefront.md) |
| `PRD-015` | Manajemen Pesanan Admin | [PRD-015-manajemen-pesanan-admin.md](./PRD-015-manajemen-pesanan-admin.md) |
| `PRD-016` | Manajemen Produk dan Varian | [PRD-016-manajemen-produk-varian.md](./PRD-016-manajemen-produk-varian.md) |
| `PRD-017` | Dashboard Analitik dan Laporan PDF | [PRD-017-dashboard-analitik-laporan-pdf.md](./PRD-017-dashboard-analitik-laporan-pdf.md) |
| `PRD-018` | Analisis dan Visualisasi FP-Growth | [PRD-018-analisis-visualisasi-fpgrowth.md](./PRD-018-analisis-visualisasi-fpgrowth.md) |
| `PRD-019` | Manajemen Hero Banner | [PRD-019-manajemen-hero-banner.md](./PRD-019-manajemen-hero-banner.md) |
| `PRD-020` | Manajemen Kode Promo | [PRD-020-manajemen-kode-promo.md](./PRD-020-manajemen-kode-promo.md) |
| `PRD-021` | Manajemen Admin dan Undangan Staf | [PRD-021-manajemen-admin-undangan-staf.md](./PRD-021-manajemen-admin-undangan-staf.md) |
| `PRD-022` | Audit Log Aktivitas | [PRD-022-audit-log-aktivitas.md](./PRD-022-audit-log-aktivitas.md) |
| `PRD-023` | Halaman Konten, Panduan, dan Legal | [PRD-023-halaman-konten-panduan-legal.md](./PRD-023-halaman-konten-panduan-legal.md) |
| `PRD-024` | SEO, PWA, dan Kesiapan Akses Publik | [PRD-024-seo-pwa-kesiapan-akses-publik.md](./PRD-024-seo-pwa-kesiapan-akses-publik.md) |

---

## PRD-001 — Registrasi dan Verifikasi Akun

**Aktor:** Pengunjung (guest), Sistem.

### Ringkasan

Pengunjung membuat akun dengan email @gmail.com dan membuktikan kepemilikan email lewat kode OTP 6 digit. Setelah terverifikasi, akun berperan "user" dan sesi aktif.

### Alur Bisnis

1. Pengunjung membuka halaman daftar dan mengisi nama lengkap (maks 100 karakter), email, dan password (minimal 8 karakter).
2. Sistem menolak email selain domain @gmail.com.
3. Bila email sudah terdaftar dan terverifikasi, sistem menolak dengan pesan email sudah terdaftar. Bila email terdaftar namun belum terverifikasi, sistem TIDAK mengubah nama/password akun lama; sistem hanya mengirim ulang kode OTP ke pemilik email asli.
4. Sistem membuat akun belum terverifikasi, membuat kode OTP 6 digit, membatalkan OTP lama yang belum terpakai, dan mengirimkan OTP lewat email.
5. Pengunjung memasukkan kode OTP pada form registrasi.
6. Sistem memverifikasi OTP (sekali pakai, berlaku 10 menit, maksimal 5 percobaan salah), menandai email terverifikasi, menerbitkan sesi, dan mengarahkan pengguna ke beranda.

### Aturan Bisnis

- Format email wajib @gmail.com (tidak membedakan huruf besar/kecil, dirapikan).
- Password minimal 8 karakter. OTP berlaku 10 menit; kirim ulang paling cepat 60 detik setelah OTP terakhir; OTP lama tidak berlaku setelah OTP baru dibuat.
- OTP disimpan dalam bentuk hash; 5 percobaan salah membatalkan OTP tersebut.
- Nama akun yang belum terverifikasi tidak dapat diubah lewat pendaftaran ulang (mencegah pengambilalihan akun).

### Kriteria Penerimaan

- Email non-@gmail.com ditolak dengan pesan yang jelas.
- OTP yang benar membuat email terverifikasi dan pengguna langsung masuk.
- OTP kedaluwarsa/salah ditolak dan pengguna dapat meminta OTP baru setelah 60 detik.
- Pendaftaran ulang email yang belum terverifikasi tidak mengubah password akun tersebut.

---

## PRD-002 — Login, Logout, dan Keamanan Sesi

**Aktor:** Pengguna terdaftar, Admin, Owner, Sistem.

### Ringkasan

Pengguna masuk dengan email dan password, memperoleh sesi yang aman, dan dapat keluar. Sistem mengelola perpanjangan sesi dan pencabutan sesi tanpa mengganggu keamanan akun.

### Alur Bisnis

1. Pengguna mengisi email dan password di halaman masuk.
2. Sistem memeriksa: akun ada, password cocok, akun aktif, dan email sudah terverifikasi.
3. Bila valid, sistem menerbitkan sesi: token akses berumur pendek (15 menit) dan token segar yang selalu berganti setiap kali sesi diperpanjang. Sesi dicatat (perangkat dan alamat IP).
4. Setiap permintaan berikutnya memakai sesi tersebut; perpanjangan dilakukan otomatis sehingga pengguna tidak perlu memasukkan password lagi selama sesi masih berlaku.
5. Logout mencabut sesi di sistem dan menghapus sesi di peramban pengguna.

### Aturan Bisnis

- Password diverifikasi dengan bcrypt; tidak pernah disimpan dalam teks biasa.
- Akun belum terverifikasi atau tidak aktif ditolak saat login.
- Setiap perpanjangan sesi merotasi token segar; token lama langsung tidak berlaku (satu kali pakai). Beberapa permintaan yang berjalan bersamaan memakai hasil perpanjangan yang sama.
- Perubahan password, reset password, penerimaan undangan admin, dan perubahan peran oleh owner mencabut seluruh sesi pengguna dan menaikkan versi token sehingga sesi lama gugur.
- Peran pengguna diambil dari data akun terbaru setiap permintaan, bukan dari isi token.

### Kriteria Penerimaan

- Login dengan password salah, akun belum verifikasi, atau akun nonaktif menghasilkan pesan yang sesuai dan tidak menerbitkan sesi.
- Token segar tidak dapat dipakai dua kali.
- Logout membuat sesi tidak dapat dipakai lagi.
- Perubahan peran/password langsung mematikan sesi lama.

---

## PRD-003 — Lupa dan Reset Password

**Aktor:** Pengunjung/pengguna, Sistem.

### Ringkasan

Pengguna dapat meminta tautan reset password ke email terdaftar dan mengatur password baru.

### Alur Bisnis

1. Pengguna memasukkan email di halaman lupa password.
2. Sistem selalu menampilkan respons umum yang sama (tidak membocorkan apakah email terdaftar).
3. Bila email terdaftar dan aktif, sistem membuat token reset (berlaku 30 menit), menyimpannya dalam bentuk hash, dan mengirim tautan reset ke email.
4. Pengguna membuka tautan, sistem memeriksa token masih berlaku, lalu pengguna mengisi password baru (minimal 8 karakter).
5. Sistem menyimpan password baru, membatalkan token, mencabut seluruh sesi lama, dan meminta pengguna masuk kembali.

### Aturan Bisnis

- Token reset sekali pakai, kedaluwarsa 30 menit setelah dibuat.
- Permintaan ulang dalam waktu dekat dibatasi (cooldown) untuk mencegah penyalahgunaan.
- Password baru tidak boleh sama dengan password lama? Tidak diwajibkan; yang wajib adalah panjang minimal 8 karakter.
- Tautan reset yang tidak valid ditampilkan sebagai kegagalan pada halaman lupa password.

### Kriteria Penerimaan

- Email tak terdaftar tetap mendapat respons umum dan tidak menerima email.
- Token kedaluwarsa/terpakai ditolak.
- Setelah reset berhasil, semua sesi lama tidak berlaku.

---

## PRD-004 — Profil dan Buku Alamat

**Aktor:** Pengguna (user), Sistem.

### Ringkasan

Pengguna mengelola data diri dan daftar alamat pengiriman tersimpan.

### Alur Bisnis

1. Pengguna membuka halaman profil: melihat dan mengubah nama, nomor HP, dan alamat.
2. Pengguna membuka buku alamat: melihat daftar alamat; alamat default ditandai.
3. Menambah alamat: label (bawaan "Rumah"), nama penerima, telepon, alamat jalan, kode pos 5 digit, area tujuan (hasil pencarian wilayah), dan pilihan jadikan default. Alamat pertama otomatis menjadi default.
4. Mengubah/menghapus alamat; menetapkan alamat lain sebagai default (default lama otomatis tidak default lagi).

### Aturan Bisnis

- Nama wajib diisi (2-100 karakter); nomor HP mengikuti format Indonesia (+62/62/0 diikuti 8-13 angka); kode pos 5 digit; alamat maksimal 500 karakter.
- Bila alamat default dihapus, alamat lain dipromosikan menjadi default.
- Nilai kosong yang dikirim untuk field opsional ditolak sebagai isian tidak valid (bukan menyebabkan kegagalan sistem).
- Data profil hanya dapat diubah oleh pemiliknya.

### Kriteria Penerimaan

- Perubahan profil tersimpan dan tampil di seluruh halaman.
- Alamat baru dengan area tujuan tersimpan dapat dipakai saat checkout.
- Menetapkan default membuat tepat satu alamat berstatus default.

---

## PRD-005 — Katalog dan Detail Produk

**Aktor:** Pengunjung, Pelanggan, Sistem.

### Ringkasan

Pengunjung dapat menelusuri katalog produk dan melihat detail produk beserta varian, stok, ulasan, dan rekomendasi terkait.

### Alur Bisnis

1. Pengunjung membuka beranda: banner hero, daftar produk dengan foto, nama, dan harga mulai dari varian termurah.
2. Pengunjung membuka detail produk: galeri foto, nama, deskripsi, pilihan varian (ukuran, harga, stok), indikator ketersediaan (tersedia / stok terbatas / habis), jumlah, tombol tambah ke keranjang, daftar ulasan, dan rekomendasi produk terkait (FP-Growth).
3. Pengunjung mencari produk; pencarian mencocokkan nama produk.
4. Pengunjung tanpa akun tetap dapat melihat katalog dan ulasan; menambah ke keranjang memerlukan login.

### Aturan Bisnis

- Harga yang dipakai adalah harga varian yang dipilih; produk dapat memiliki lebih dari satu varian ukuran.
- Produk atau varian dengan stok 0 ditandai habis dan tidak dapat ditambahkan ke keranjang.
- Rekomendasi terkait hanya menampilkan produk yang memiliki stok.
- Nama produk unik (tidak boleh sama dengan produk lain tanpa membedakan huruf besar/kecil); ukuran varian unik dalam satu produk.

### Kriteria Penerimaan

- Katalog menampilkan seluruh produk aktif beserta harga mulai.
- Detail produk menampilkan varian dan status stok yang benar.
- Produk terkait muncul hanya bila aturan asosiasi tersedia.

---

## PRD-006 — Keranjang Belanja

**Aktor:** Pelanggan, Sistem.

### Ringkasan

Pelanggan mengumpulkan produk di keranjang sebelum membuat pesanan.

### Alur Bisnis

1. Pelanggan memilih varian dan jumlah lalu menekan "Tambah ke Keranjang".
2. Sistem menambah item baru atau menambah jumlah bila item yang sama sudah ada.
3. Pelanggan membuka keranjang: daftar item (foto, nama, ukuran, harga satuan, jumlah, subtotal), kontrol tambah/kurangi jumlah, hapus item, kode promo, dan total belanja.
4. Pelanggan menekan "Buat Pesanan" untuk lanjut ke checkout (lihat PRD-008).

### Aturan Bisnis

- Jumlah per item 1 sampai 999.
- Saat menambah atau menaikkan jumlah, jumlah tidak boleh melebihi stok varian; pesan menyebutkan sisa stok.
- Menurunkan jumlah selalu diperbolehkan walau stok varian sudah turun di bawah jumlah keranjang (mis. stok menjadi 3 sementara keranjang berisi 5), agar pelanggan dapat menyesuaikan jumlah; kenaikan tetap dibatasi stok.
- Satu varian hanya muncul satu kali per keranjang pelanggan.
- Jumlah item keranjang (total kuantitas) ditampilkan sebagai lencana keranjang.

### Kriteria Penerimaan

- Item yang sama menambah jumlah, bukan duplikat baris.
- Jumlah melebihi stok ditolak dengan pesan.
- Menghapus item menghapusnya dari keranjang pengguna tersebut.

---

## PRD-007 — Kode Promo dan Diskon

**Aktor:** Pelanggan, Owner, Sistem.

### Ringkasan

Pelanggan memakai kode promo saat keranjang/checkout untuk memperoleh potongan; Owner mengelola kode promo (PRD-020). Kuota promo diklaim atomik saat pesanan dibuat.

### Alur Bisnis

1. Pelanggan memasukkan kode promo di keranjang (atau saat membuat pesanan).
2. Sistem memvalidasi: kode ada, aktif, sudah memasuki tanggal mulai, belum melewati tanggal akhir, kuota pemakaian belum habis, minimal belanja terpenuhi.
3. Sistem menghitung diskon:
   - tipe nominal: nilai diskon langsung;
   - tipe persentase: subtotal x nilai / 100, dibulatkan, dibatasi maksimal diskon bila diisi. Diskon tidak boleh melebihi subtotal.
4. Saat pesanan dibuat, sistem mengklaim satu kuota secara atomik (hanya berhasil bila promo aktif dan jumlah pemakaian masih di bawah batas). Bila klaim gagal, pesanan ditolak.
5. Kuota dikembalikan bila pesanan batal/kedaluwarsa atau di-refund sebelum barang dikirim.

### Aturan Bisnis

- Validasi promo terjadi dua lapis: saat pengecekan di keranjang dan saat pembuatan pesanan (kondisi bisa berubah di antara keduanya).
- Satu pesanan hanya memakai satu kode promo; kode disimpan bersama pesanan.
- Kuota berkurang tepat satu per pesanan berhasil, dan tidak dapat turun di bawah nol.
- Diskon maksimal adalah nilai total pesanan (subtotal), bukan termasuk ongkos kirim.
- Pengembalian kuota aman dipanggil berulang: hanya mengurangi bila jumlah pemakaian > 0.

### Kriteria Penerimaan

- Kode tidak aktif/kedaluwarsa/kuota habis/minimal belanja kurang ditolak dengan pesan masing-masing.
- Perhitungan persentase dengan maksimal diskon benar.
- Kuota bertambah saat checkout dan kembali saat batal.

---

## PRD-008 — Checkout dan Finalisasi Pesanan

**Aktor:** Pelanggan, Sistem, Biteship.

### Ringkasan

Pelanggan mengubah keranjang menjadi pesanan draft, lalu melengkapi data pengiriman dan memilih kurir; sistem memverifikasi ongkir dan menghasilkan total akhir.

### Alur Bisnis (Pembuatan Pesanan)

1. Pelanggan menekan "Buat Pesanan" dari keranjang.
2. Sistem mengambil item keranjang beserta harga & stok terkini; keranjang kosong ditolak.
3. Sistem mencadangkan stok tiap varian secara atomik; bila satu gagal, seluruh pencadangan dibatalkan dan pesanan tidak dibuat.
4. Bila kode promo dipakai, kuota diklaim dan diskon dihitung.
5. Sistem membuat nomor invoice unik INV-{waktu}-{8 karakter}, menyimpan pesanan draft (subtotal, diskon, total awal, kode promo, salinan item), dan menghapus item keranjang yang dipesan.
6. Pesanan yang sudah dicek ulang keranjangnya tidak dapat diserobot oleh perubahan keranjang bersamaan.

### Alur Bisnis (Finalisasi)

7. Pelanggan membuka halaman pembayaran untuk pesanan draft/pending miliknya.
8. Pelanggan memilih alamat (dari buku alamat atau isian baru) dan kurir dari tarif Biteship.
9. Saat menekan "Bayar Sekarang", sistem memvalidasi kelengkapan data dan status pesanan, menghitung ulang berat & dimensi paket, meminta tarif resmi Biteship, mencocokkan kurir dan tarif (toleransi selisih Rp1), lalu menghitung total akhir = subtotal - diskon + ongkir.
10. Total Rp0: pesanan langsung paid dengan metode "Promo (Gratis)". Total > Rp0: pesanan menjadi pending dan dilanjutkan ke pembayaran (PRD-009). Bila pesanan sudah pending dan total berubah, transaksi pembayaran lama harus berhasil dibatalkan lebih dulu.

### Aturan Bisnis

- Berat paket = berat varian (bawaan 340 g) x jumlah + 100 g kardus + 30 g bubble per toples.
- Dimensi paket: diameter varian (bawaan 9 cm) + 1 cm jarak; jumlah kolom = akar kuadrat dari toples per lapis; lapis = 1 bila <= 4 toples, selain itu 2 lapis; panjang/lebar/tinggi ditambah padding 4 cm; tinggi = tinggi varian (bawaan 7 cm) x lapis + 4 cm.
- Data pengiriman wajib: nama, telepon, alamat, kota, kode pos 5 digit, area tujuan, kurir.
- total akhir tidak pernah negatif.
- Sinkronisasi profil saat finalisasi hanya mengisi field yang masih kosong.

### Kriteria Penerimaan

- Keranjang kosong / stok tidak cukup / promo gagal -> pesanan tidak dibuat, stok tidak berubah.
- Total akhir dan ongkir sama dengan tarif resmi; selisih > Rp1 ditolak.
- Draft lebih dari 30 menit dibatalkan otomatis.

---

## PRD-009 — Pembayaran Midtrans

**Aktor:** Pelanggan, Sistem, Midtrans.

### Ringkasan

Pembayaran pesanan pending melalui Midtrans Snap dan konfirmasi otomatis lewat notifikasi pembayaran (webhook) yang terverifikasi.

### Alur Bisnis

1. Pelanggan menekan "Bayar" pada pesanan pending; sistem meminta token pembayaran Midtrans Snap dengan nominal = total pesanan.
2. Popup Midtrans Snap tampil; pelanggan memilih metode (virtual account bank, e-wallet, QRIS, kartu, dan metode lain) dan menyelesaikan pembayaran.
3. Midtrans mengirim notifikasi pembayaran. Sistem:
   - **(a)** memverifikasi tanda tangan SHA-512 (order_id + status_code + gross_amount + server key) secara timing-safe;
   - **(b)** mencocokkan nominal notifikasi dengan total pesanan;
   - **(c)** memetakan status: capture + fraud accept / settlement -> paid; capture + fraud deny, cancel, deny, expire -> cancelled; refund, chargeback -> refunded;
   - **(d)** mengabaikan notifikasi untuk pesanan berstatus terminal, kecuali notifikasi refund/chargeback (termasuk untuk pesanan delivered), dan mengabaikan partial_refund (hanya dicatat);
   - **(e)** mengubah status pesanan secara atomik dan mencatat metode pembayaran (bank_transfer dengan nomor VA bank -> "{BANK} Virtual Account"; echannel -> "Mandiri Bill Payment").
4. Notifikasi yang nominalnya tidak cocok ditolak (403) dan dicatat sebagai anomali.
5. Pembatalan transaksi pending diupayakan ke layanan Midtrans (best-effort; bila transaksi belum ada atau tidak dapat dibatalkan, kegagalan diabaikan agar perubahan status tetap berhasil).

### Aturan Bisnis

- Token pembayaran hanya dibuat untuk pesanan pending milik pelanggan dan total > 0.
- Notifikasi valid tetapi status pesanan sudah terminal tidak mengubah data; refund/chargeback pada pesanan delivered tetap diproses ke refunded.
- Stok tidak dikurangi ulang saat paid (sudah dicadangkan saat checkout).
- Stok dan kuota promo dikembalikan saat pending -> cancelled dan paid/cancel_requested -> refunded (tidak untuk delivered).
- Mode simulasi lokal (tanpa Midtrans) tersedia untuk demonstrasi: pelanggan dapat mensimulasikan settlement, pending, expire, cancel, dan refund. Mode simulasi hanya aktif saat mode mock.

### Kriteria Penerimaan

- Notifikasi dengan tanda tangan salah ditolak 403.
- Nominal tidak cocok ditolak tanpa mengubah status.
- Settlement valid mengubah pesanan pending menjadi paid beserta metode pembayaran.
- Expire mengubah status menjadi cancelled dan mengembalikan stok.

---

## PRD-010 — Pengiriman dan Pelacakan Biteship

**Aktor:** Admin/Owner, Pelanggan, Sistem, Biteship, Kurir.

### Ringkasan

Admin/Owner membuat pengiriman pesanan paid melalui Biteship, sistem menyimpan nomor resi, dan status pengiriman diperbarui otomatis dari notifikasi Biteship. Pembeli dapat melacak resi.

### Alur Bisnis

1. Admin/Owner menekan "Kirim" pada pesanan berstatus paid di dashboard.
2. Sistem memvalidasi kelayakan (status paid, belum ada nomor pengiriman, data penerima/alamat/kurir lengkap, kurir dikenali) dan mengunci permintaan pengiriman (kunci 5 menit; dilepas bila gagal) agar tidak terjadi pengiriman ganda.
3. Sistem mengirim data ke Biteship: asal toko (Balikpapan), penerima, tujuan, kurir & layanan, referensi nomor invoice, satu paket berisi nilai barang (total - ongkir), berat, dimensi, kategori makanan.
4. Biteship mengembalikan nomor pengiriman & nomor resi; sistem menyimpan keduanya, mengubah status menjadi shipped, mencatat audit log "create_shipment". Bila penyimpanan gagal setelah Biteship berhasil, nomor pengiriman tetap disimpan agar tidak membuat pengiriman kedua.
5. Notifikasi status dari Biteship (ditandatangani HMAC-SHA256, atau diverifikasi ulang ke Biteship bila rahasia webhook belum diatur) memetakan: confirmed/allocated/picking_up/picked/dropping_off/on_hold/in_transit/return_in_transit -> shipped; delivered -> delivered; cancelled/rejected -> cancelled; returned -> returned.
6. Pesanan berstatus terminal diabaikan. Stok dan kuota promo dikembalikan hanya saat menjadi cancelled/returned (return_in_transit belum dianggap final). Notifikasi shipped untuk status cancel_requested diabaikan.
7. Pelacakan manual dengan nomor resi tersedia untuk pelanggan/admin; bila hasil lacak menyatakan delivered, pesanan ditandai delivered.

### Aturan Bisnis

- Pengiriman hanya untuk pesanan paid; satu pesanan hanya satu pengiriman aktif.
- Kurir yang didukung: JNE, J&T, SiCepat, AnterAja, Ninja (ditambah alias IDE, POS, TIKA, Wahana).
- Berat/dimensi memakai hasil perhitungan saat finalisasi; fallback 340 g / 19x19x10 cm bila kosong.
- Mode simulasi lokal tersedia: membuat nomor pengiriman/resi palsu, memajukan status (picking_up, picked, in_transit, dropping_off, delivered, returned), dan riwayat pelacakan lokal.

### Kriteria Penerimaan

- Pesanan non-paid tidak dapat dikirimi.
- Permintaan ganda bersamaan hanya menghasilkan satu pengiriman.
- Notifikasi HMAC valid memperbarui status; tanda tangan salah ditolak (403).
- Retur (returned) mengembalikan stok; return_in_transit belum.

---

## PRD-011 — Riwayat Pesanan dan Invoice PDF

**Aktor:** Pelanggan, Sistem.

### Ringkasan

Pelanggan melihat seluruh pesanan atas namanya, detail tiap pesanan, status, pengiriman, dan mengunduh invoice PDF.

### Alur Bisnis

1. Pelanggan membuka halaman riwayat pesanan: daftar pesanan (nomor invoice, tanggal, status, total, tombol detail) dengan filter tab status.
2. Pelanggan membuka detail pesanan: daftar item (gambar, nama, ukuran, jumlah, harga), informasi pengiriman (alamat, kurir, nomor resi), rincian harga (subtotal, diskon, ongkir, total), dan aksi yang tersedia sesuai status.
3. Pelanggan mengunduh invoice PDF berisi identitas toko, nomor invoice, data pembeli, item, rincian biaya, dan status.
4. Aksi sesuai status: "Lanjutkan Pembayaran" untuk draft/pending (termasuk total Rp0), "Batalkan Pesanan"/"Ajukan Pembatalan" (PRD-012), "Lacak Paket" untuk shipped.
5. Pesanan milik pengguna lain tidak dapat dilihat (respons tidak ditemukan).

### Aturan Bisnis

- Halaman status pesanan setelah pembayaran menampilkan status sesuai hasil: berhasil (paid), menunggu (pending), pengajuan pembatalan (cancel_requested), gagal (cancelled/refunded/returned).
- Riwayat hanya memuat pesanan milik pengguna yang masuk.
- Bila sesi berakhir, pengguna diminta masuk kembali (bukan ditampilkan sebagai daftar kosong).

### Kriteria Penerimaan

- Semua pesanan pengguna tampil dengan status yang benar.
- Detail hanya menampilkan aksi yang valid untuk status tersebut.
- Invoice PDF dapat diunduh dan memuat data pesanan.

---

## PRD-012 — Pembatalan Pesanan

**Aktor:** Pelanggan, Admin, Owner, Sistem.

### Ringkasan

Pembeli dapat membatalkan pesanan sebelum dibayar dan mengajukan pembatalan setelah dibayar; Admin/Owner memutuskan pengajuan dan dapat melakukan refund/retur. (Lihat juga BPMN §6.8.)

### Alur Bisnis

1. Pesanan draft/pending: pelanggan menekan "Batalkan Pesanan". Sistem mengubah status menjadi cancelled, mengembalikan stok tiap item dan kuota promo, serta (untuk pending) mengupayakan pembatalan transaksi Midtrans.
2. Pesanan paid: pelanggan menekan "Ajukan Pembatalan". Status menjadi cancel_requested; menunggu keputusan Admin/Owner.
3. Admin/Owner di dashboard mengubah status sesuai transisi yang diizinkan: draft -> pending/cancelled; pending -> paid/cancelled; paid -> shipped/delivered/cancelled/refunded; shipped -> delivered/returned; cancel_requested -> cancelled/paid.
4. Perubahan ke cancelled/refunded (dari draft/pending/paid/cancel_requested) atau returned (dari shipped) mengembalikan stok & kuota promo dalam satu transaksi; pending -> cancelled juga membatalkan transaksi Midtrans.
5. Penolakan pengajuan (cancel_requested -> paid) mengembalikan pesanan ke paid.
6. Setiap perubahan status dicatat di audit log (from -> to).

### Aturan Bisnis

- Pelanggan hanya dapat membatalkan pesanan miliknya dengan status draft/pending (atau mengajukan saat paid).
- Status terminal (delivered, cancelled, refunded, returned) terkunci.
- Refund dana dilakukan manual oleh Owner di luar sistem; sistem hanya mencatat status refunded.
- Perubahan status memakai penguncian optimistis (status harus sama dengan yang dibaca) sehingga dua perubahan bersamaan tidak menimpa satu sama lain.

### Kriteria Penerimaan

- Pembatalan draft/pending mengembalikan stok dan kuota promo.
- Pengajuan cancel_requested dapat disetujui (cancelled) atau ditolak (paid).
- Transisi tidak valid ditolak dengan pesan jelas.

---

## PRD-013 — Ulasan dan Rating Produk

**Aktor:** Pelanggan, Admin, Owner, Sistem.

### Ringkasan

Pelanggan memberi rating dan ulasan per produk; Admin/Owner dapat membalas atau menghapus ulasan; ulasan tampil di halaman produk.

### Alur Bisnis

1. Pelanggan membuka detail produk dan mengisi rating 1-5 bintang serta komentar.
2. Sistem memvalidasi produk ada, varian (bila dipilih) milik produk tersebut, rating 1-5, komentar 3-1000 karakter, dan pelanggan belum pernah mengulas produk yang sama.
3. Ulasan tersimpan dengan nama tampilan pengguna dan tampil di halaman produk.
4. Admin/Owner dapat membalas (1-1000 karakter) atau menghapus ulasan.
5. Pemilik ulasan dapat menghapus ulasannya sendiri; Admin/Owner juga dapat menghapus ulasan.

### Aturan Bisnis

- Satu ulasan per produk per pengguna (kombinasi produk + pengguna unik).
- Rating 1-5; komentar 3-1000 karakter; balasan 1-1000 karakter.
- Varian ulasan opsional dan harus milik produk yang diulas.
- Penghapusan ulasan boleh dilakukan oleh pemilik ulasan sendiri atau Admin/Owner; membalas ulasan hanya dapat dilakukan Admin/Owner.
- Menulis ulasan tidak dibatasi status pesanan di sistem saat ini (ulasan terbuka untuk pembeli yang sudah masuk).

### Kriteria Penerimaan

- Ulasan kedua untuk produk yang sama ditolak.
- Ulasan tampil beserta nama dan rating.
- Admin/Owner dapat membalas dan menghapus; pemilik ulasan dapat menghapus ulasannya sendiri.

---

## PRD-014 — Rekomendasi Bundling FP-Growth di Storefront

**Aktor:** Pengunjung, Pelanggan, Owner, Sistem.

### Ringkasan

Rekomendasi produk yang sering dibeli bersamaan ditampilkan di halaman detail produk (single) dan keranjang belanja (batch), berdasarkan aturan asosiasi hasil analisis FP-Growth.

### Alur Bisnis

1. Owner menjalankan analisis FP-Growth di dashboard (PRD-018) sehingga tersedia aturan asosiasi.
2. Pengunjung membuka detail produk: sistem memakai nama produk untuk mencari aturan yang relevan dan menampilkan produk yang direkomendasikan (maksimal 6), lengkap dengan harga, gambar, dan tingkat keyakinan (confidence).
3. Pelanggan membuka keranjang: sistem menerima daftar nama produk di keranjang dan mengembalikan maksimal 6 saran produk berstok yang belum ada di keranjang, dengan label "karena membeli ...".
4. Rekomendasi tidak memerlukan login dan dibatasi 30 permintaan per 60 detik.

### Aturan Bisnis

- Pencocokan dua arah: produk bisa berperan sebagai antecedent (A -> B) maupun consequent (B -> A); arah langsung diutamakan. Perbandingan nama tanpa membedakan huruf besar/kecil.
- Hanya produk yang memiliki stok yang ditampilkan.
- Label "karena membeli" hanya memuat produk yang memang ada di keranjang (irisan antecedent).
- Untuk keranjang, aturan yang semua antecedent-nya ada di keranjang diprioritaskan; duplikat produk digabung dengan confidence tertinggi.
- Aturan yang consequent-nya sudah ada di keranjang tidak disarankan ulang.

### Kriteria Penerimaan

- Produk yang hanya muncul sebagai consequent tetap mendapat rekomendasi.
- Maksimal 6 saran, tanpa produk yang sudah di keranjang, tanpa produk stok 0.
- Hasil sama untuk pencarian dengan huruf besar/kecil berbeda.

---

## PRD-015 — Manajemen Pesanan Admin

**Aktor:** Admin, Owner, Sistem.

### Ringkasan

Admin/Owner memantau seluruh pesanan, memfilter, dan memproses status pesanan di dashboard.

### Alur Bisnis

1. Admin/Owner membuka tab Pesanan: daftar pesanan (invoice, nama pelanggan, tanggal, status, total) dengan filter status dan pencarian (invoice, nama, telepon) serta pagination.
2. Detail pesanan menampilkan item, info pengiriman, dan rincian harga.
3. Aksi per status: "Atur Pengiriman" (paid -> membuat pengiriman Biteship), "Lacak Paket" (shipped, hasil delivered menandai delivered), "Tandai Selesai" (shipped -> delivered), "Tolak Pembatalan" (cancel_requested -> paid), "Batalkan"/"Setujui Pembatalan" (-> cancelled).
4. Perubahan status lain (refunded, pending -> paid, shipped -> returned) dilakukan lewat aksi ubah status sesuai aturan transisi PRD-012.
5. Semua perubahan status tercatat di audit log.

### Aturan Bisnis

- Hanya Admin/Owner yang dapat mengakses seluruh pesanan.
- Transisi status mengikuti daftar yang diizinkan; status terminal tidak dapat diubah.
- Pembatalan/refund/retur dari status tertentu mengembalikan stok & kuota promo (lihat PRD-012).
- Pagination bawaan 20 per halaman, maksimal 100.

### Kriteria Penerimaan

- Filter dan pencarian mengembalikan data yang sesuai.
- Aksi hanya tersedia untuk status yang tepat.
- Perubahan status tercatat lengkap (dari -> ke).

---

## PRD-016 — Manajemen Produk dan Varian

**Aktor:** Admin, Owner, Sistem.

### Ringkasan

Admin/Owner mengelola produk, varian, stok, harga, dimensi, dan foto produk.

### Alur Bisnis

1. Admin/Owner membuka tab Produk: daftar varian (thumbnail, nama produk, ukuran, harga, stok, berat, dimensi).
2. Tambah produk: mengisi nama, deskripsi, varian (ukuran 300gr/500gr, harga, stok, berat, tinggi, diameter), dan mengunggah sampai 3 foto varian. Slug dibuat otomatis dari nama produk.
3. Edit: mengubah data produk/varian/foto; foto utama tidak boleh dikosongkan menjadi null.
4. Hapus: menghapus varian; bila varian terakhir dihapus, produk induk beserta fotonya dihapus.
5. Sistem membersihkan file foto lama yang tidak lagi dipakai pada perubahan/penghapusan.
6. Semua perubahan dicatat di audit log (create_product, update_product, delete_product).

### Aturan Bisnis

- Nama produk harus unik antar produk; ukuran varian harus unik dalam satu produk (tanpa membedakan huruf besar/kecil), baik saat tambah maupun ubah.
- Slug unik; dibuat otomatis.
- Harga dan stok berupa angka; berat dalam gram; tinggi & diameter dalam cm.
- Stok tidak boleh negatif.

### Kriteria Penerimaan

- Produk baru tampil di katalog dengan harga mulai dari varian termurah.
- Duplikat nama/ukuran ditolak.
- Hapus varian terakhir menghapus produk induk.
- Setiap mutasi tercatat di audit log.

---

## PRD-017 — Dashboard Analitik dan Laporan PDF

**Aktor:** Owner, Sistem.

### Ringkasan

Owner memantau performa penjualan dan ekspor laporan ke PDF.

### Alur Bisnis

1. Owner membuka tab Ringkasan (hanya owner).
2. Sistem menampilkan KPI: pendapatan, jumlah pesanan, jumlah aturan bundling aktif, total produk.
3. Owner memilih periode: Bulan Ini, Tahun Ini, atau Semua Waktu. Angka KPI, produk terlaris, dan grafik menyesuaikan periode; sistem juga menyediakan ringkasan hari ini, 7 hari, 30 hari.
4. Grafik pendapatan per periode ditampilkan; produk terlaris memuat gambar, nama, jumlah terjual, harga.
5. Owner mengekspor laporan PDF (KPI, ringkasan periode, produk terlaris, daftar bundling) dengan footer per halaman.

### Aturan Bisnis

- Dasar perhitungan: pesanan berstatus delivered.
- Zona waktu memakai WITA (Asia/Makassar, UTC+8); batas hari dihitung pada 00:00 WITA.
- Periode tidak dikenal diperlakukan sebagai "semua waktu"; cache dipisahkan per periode.
- Harga produk terlaris memakai harga terbaru pada pesanan.

### Kriteria Penerimaan

- Angka KPI berbeda sesuai periode yang dipilih.
- Produk terlaris terurut dari jumlah terjual terbanyak.
- Laporan PDF dapat diunduh dan isinya sama dengan dashboard.

---

## PRD-018 — Analisis dan Visualisasi FP-Growth

**Aktor:** Owner, Sistem.

### Ringkasan

Owner menjalankan analisis asosiasi produk (FP-Growth) dari data pesanan selesai dan melihat visualisasi 8 langkah prosesnya.

### Alur Bisnis

1. Owner membuka tab Ringkasan, panel "Rekomendasi Bundling", lalu menekan "Jalankan FP-Growth".
2. Owner mengatur minSupport (1%-50%, bawaan 3%) dan minConfidence (10%-100%, bawaan 50%).
3. Sistem mengambil maksimal 10.000 pesanan delivered terbaru, menjalankan 8 langkah FP-Growth, membentuk aturan (support >= minSupport, confidence >= minConfidence, lift > 1,0), menyaring maksimal 10 aturan (maksimal 5 aturan 3-itemset, sisanya 2-itemset), mengganti aturan lama dalam satu transaksi, dan membersihkan cache.
4. Bila tidak ada pesanan delivered, aturan lama dihapus dan cache dibersihkan.
5. Owner melihat visualisasi 8 langkah (accordion) dan daftar bundling aktif (maksimal 5 trio + pasangan hingga 10 kartu).
6. Hasil aturan dipakai rekomendasi storefront (PRD-014).

### Aturan Bisnis

- Hanya Owner yang dapat menjalankan (3 permintaan per 60 detik).
- Parameter di luar rentang ditolak; nilai kosong memakai bawaan.
- Transaksi per pesanan memakai nama produk unik; pesanan tanpa item dilewati.
- Bila perhitungan tidak menghasilkan apa pun karena parameter tidak valid, aturan lama tidak dihapus.

### Kriteria Penerimaan

- Aturan tersimpan dan muncul di daftar bundling.
- Angka support/confidence/lift benar terhadap data uji.
- Menjalankan ulang mengganti aturan lama tanpa menyisakan duplikat.

---

## PRD-019 — Manajemen Hero Banner

**Aktor:** Owner, Sistem.

### Ringkasan

Owner mengelola banner hero yang tampil di beranda.

### Alur Bisnis

1. Owner membuka tab Pengaturan > Banner: daftar banner (judul, gambar, aktif, urutan).
2. Tambah: mengisi judul, subjudul (opsional), gambar, tautan tujuan (opsional), kode promo terkait (opsional), teks tombol (bawaan "Belanja Sekarang"), urutan, status aktif.
3. Edit/Hapus dengan konfirmasi.
4. Banner aktif tampil di hero carousel beranda sesuai urutan.

### Aturan Bisnis

- Hanya Owner yang dapat mengelola banner.
- Judul dan gambar wajib; urutan berupa angka; status aktif menentukan tampil/tidak.
- Semua perubahan dicatat di audit log (create_banner, update_banner, delete_banner).
- Hanya basis data banner yang dipakai beranda; banner nonaktif tidak ditampilkan.

### Kriteria Penerimaan

- Banner baru langsung tampil (bila aktif) di beranda sesuai urutan.
- Menonaktifkan banner menyembunyikannya tanpa menghapus data.
- Mutasi tercatat di audit.

---

## PRD-020 — Manajemen Kode Promo

**Aktor:** Owner, Sistem.

### Ringkasan

Owner mengelola kode promo yang dapat dipakai pelanggan.

### Alur Bisnis

1. Owner membuka tab Pengaturan > Promo: daftar kode promo.
2. Tambah/Edit: kode (huruf kapital, angka, garis bawah; maks 50), tipe diskon (nominal/persentase), nilai diskon (1 sampai Rp999.999.999), maksimal diskon (untuk persentase), minimal belanja, batas pemakaian, tanggal mulai, tanggal berakhir, status aktif.
3. Hapus dengan konfirmasi.
4. Semua perubahan dicatat di audit log (create_promo, update_promo, delete_promo).

### Aturan Bisnis

- Kode unik dan otomatis dirapikan ke huruf kapital.
- Promo dipakai pelanggan sesuai aturan validasi PRD-007.
- Nilai diskon minimal 1; batas pemakaian 1-1.000.000 bila diisi; tanggal mengikuti format ISO.
- Promo tidak aktif/kedaluwarsa tidak dapat dipakai.

### Kriteria Penerimaan

- Kode duplikat ditolak.
- Promo baru langsung dapat divalidasi di keranjang sesuai aturannya.
- Menghapus promo tidak mempengaruhi pesanan lama yang sudah memakainya.

---

## PRD-021 — Manajemen Admin dan Undangan Staf

**Aktor:** Owner, Sistem, calon admin.

### Ringkasan

Owner mengelola daftar admin: mengundang admin baru, mengubah nama, dan menaikkan/menurunkan peran pengguna.

### Alur Bisnis

1. Owner membuka tab Pengaturan > Admin: daftar admin/owner (nama, email, peran, tanggal bergabung).
2. Undang admin: mengisi nama dan email.
   - Email belum terdaftar: sistem membuat akun admin belum terverifikasi, membuat undangan berlaku 48 jam, dan mengirim email undangan; penerima membuka tautan /invite untuk mengatur password.
   - Email sudah terdaftar belum terverifikasi: akun dipromosikan menjadi admin dan dikirimi undangan aktivasi.
   - Email sudah terverifikasi: akun dipromosikan menjadi admin.
3. Ubah nama admin.
4. Ubah peran admin <-> user. Owner tidak dapat diubah; owner tidak dapat mengubah perannya sendiri.
5. Perubahan peran mencabut seluruh sesi pengguna, menaikkan versi token, dan memutus koneksi pembaruan langsung yang sedang terbuka.
6. Semua aksi tercatat di audit log (create_admin, update_admin_name, delete_admin).

### Aturan Bisnis

- Hanya Owner yang dapat mengakses manajemen admin.
- Email admin/owner yang sudah ada ditolak saat diundang.
- Undangan berlaku 48 jam dan sekali pakai; menerima undangan membuat email terverifikasi dan menerbitkan sesi.
- Promosi/demosi tidak mengubah data pesanan milik pengguna tersebut.

### Kriteria Penerimaan

- Undangan baru menghasilkan tautan undangan yang dapat dipakai mengatur password.
- Promosi user terverifikasi langsung menjadi admin.
- Demosi membuat sesi lama tidak berlaku.

---

## PRD-022 — Audit Log Aktivitas

**Aktor:** Owner, Sistem.

### Ringkasan

Seluruh aktivitas administratif tercatat dan dapat ditelusuri Owner.

### Alur Bisnis

1. Owner membuka tab Log Aktivitas: daftar log 5 kolom (Waktu, Pengguna, Aksi, Entitas, Detail).
2. Owner memfilter berdasarkan entity_type: order, product, admin, promo, banner (semua/ salah satu); pencarian entity_type tidak membedakan huruf besar/kecil; nilai di luar daftar ditolak.
3. Owner berpindah halaman (bawaan 50 per halaman, maksimal 100).

### Aturan Bisnis

- Aksi yang dicatat: create_admin, update_admin_name, delete_admin, update_order_status, create_shipment, create_product, update_product, delete_product, create_banner, update_banner, delete_banner, create_promo, update_promo, delete_promo.
- Isi log: pengguna (id, email, peran), aksi, tipe & id entitas, detail (objek data), waktu.
- Pencatatan bersifat fire-and-forget: kegagalan menulis log tidak menggagalkan operasi utama.
- Hanya Owner yang dapat membaca audit log.

### Kriteria Penerimaan

- Filter entity_type menyaring data dengan benar; nilai tak dikenal ditolak.
- Pagination menghitung total halaman dengan benar.
- Operasi tetap berhasil walau pencatatan log gagal.

---

## PRD-023 — Halaman Konten, Panduan, dan Legal

**Aktor:** Pengunjung, Sistem.

### Ringkasan

Halaman informasi statis untuk pengunjung: konten promosi, panduan produk, dan halaman legal.

### Alur Bisnis

1. Pengunjung membuka beranda lalu memilih tautan di navigasi/footer.
2. Halaman konten: Tentang, Hampers, Hampers Lebaran, Hampers Natal, Hampers Imlek, Kue Kering, Delivery Balikpapan, serta panduan: cara menyimpan kue kering, kue kering tahan berapa lama, kue kering untuk hajatan, kue kering khas Kalimantan Timur.
3. Halaman legal: FAQ (accordion), Kebijakan Privasi, Syarat & Ketentuan, Kebijakan Pengembalian, Kontak.

### Aturan Bisnis

- Seluruh halaman dapat diakses tanpa login.
- Isi halaman konsisten dengan identitas toko (DapoerDjawa, Balikpapan) dan layanan (5 kurir).
- Halaman legal memuat ketentuan pemesanan, pembayaran, pengiriman, pembatalan, dan pengembalian.

### Kriteria Penerimaan

- Semua tautan navigasi dan footer mengarah ke halaman yang tersedia.
- Halaman FAQ dapat dibuka/tutup per pertanyaan.

---

## PRD-024 — SEO, PWA, dan Kesiapan Akses Publik

**Aktor:** Pengunjung, Sistem, mesin pencari.

### Ringkasan

Membantu calon pembeli menemukan situs melalui mesin pencari dan memudahkan akses ulang lewat perangkat.

### Alur Bisnis

1. Sistem menyediakan peta situs (sitemap) berisi halaman publik utama, aturan perayapan (robots), dan umpan RSS untuk artikel panduan.
2. Halaman produk dan artikel panduan dilengkapi judul, deskripsi, dan data terstruktur yang sesuai untuk mesin pencari; halaman privat (keranjang, checkout, riwayat, profil, dashboard) tidak diindeks.
3. Sistem mengirim pemberitahuan perubahan URL ke layanan IndexNow saat diaktifkan.
4. Situs dapat dipasang ke layar utama perangkat (PWA) dan menampilkan halaman khusus saat koneksi terputus.
5. Halaman atau alamat yang tidak ditemukan menampilkan halaman 404 yang ramah dan tautan kembali.

### Aturan Bisnis

- Alamat situs mengikuti domain produksi (dapoerdjawa.my.id).
- Hanya halaman publik yang masuk sitemap; halaman transaksi pribadi dikecualikan.
- Pemberitahuan IndexNow hanya berjalan bila kunci layanan diatur; kegagalannya tidak mengganggu pengguna.
- Halaman offline tetap memuat identitas toko dan tautan utama.

### Kriteria Penerimaan

- Sitemap dan RSS valid serta berisi URL yang benar.
- robots.txt melarang halaman privat.
- Manifest dan halaman offline tersedia.

---
