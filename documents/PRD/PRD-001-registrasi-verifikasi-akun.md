# PRD-001 — Registrasi dan Verifikasi Akun

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-001` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pengunjung (guest), Sistem. |

## Ringkasan

Pengunjung membuat akun dengan email @gmail.com dan membuktikan kepemilikan email lewat kode OTP 6 digit. Setelah terverifikasi, akun berperan "user" dan sesi aktif.

## Alur Bisnis

1. Pengunjung membuka halaman daftar dan mengisi nama lengkap (maks 100 karakter), email, dan password (minimal 8 karakter).
2. Sistem menolak email selain domain @gmail.com.
3. Bila email sudah terdaftar dan terverifikasi, sistem menolak dengan pesan email sudah terdaftar. Bila email terdaftar namun belum terverifikasi, sistem TIDAK mengubah nama/password akun lama; sistem hanya mengirim ulang kode OTP ke pemilik email asli.
4. Sistem membuat akun belum terverifikasi, membuat kode OTP 6 digit, membatalkan OTP lama yang belum terpakai, dan mengirimkan OTP lewat email.
5. Pengunjung memasukkan kode OTP pada form registrasi.
6. Sistem memverifikasi OTP (sekali pakai, berlaku 10 menit, maksimal 5 percobaan salah), menandai email terverifikasi, menerbitkan sesi, dan mengarahkan pengguna ke beranda.

## Aturan Bisnis

- Format email wajib @gmail.com (tidak membedakan huruf besar/kecil, dirapikan).
- Password minimal 8 karakter. OTP berlaku 10 menit; kirim ulang paling cepat 60 detik setelah OTP terakhir; OTP lama tidak berlaku setelah OTP baru dibuat.
- OTP disimpan dalam bentuk hash; 5 percobaan salah membatalkan OTP tersebut.
- Nama akun yang belum terverifikasi tidak dapat diubah lewat pendaftaran ulang (mencegah pengambilalihan akun).

## Kriteria Penerimaan

- Email non-@gmail.com ditolak dengan pesan yang jelas.
- OTP yang benar membuat email terverifikasi dan pengguna langsung masuk.
- OTP kedaluwarsa/salah ditolak dan pengguna dapat meminta OTP baru setelah 60 detik.
- Pendaftaran ulang email yang belum terverifikasi tidak mengubah password akun tersebut.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
