# PRD-002 — Login, Logout, dan Keamanan Sesi

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-002` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Pengguna terdaftar, Admin, Owner, Sistem. |

## Ringkasan

Pengguna masuk dengan email dan password, memperoleh sesi yang aman, dan dapat keluar. Sistem mengelola perpanjangan sesi dan pencabutan sesi tanpa mengganggu keamanan akun.

## Alur Bisnis

1. Pengguna mengisi email dan password di halaman masuk.
2. Sistem memeriksa: akun ada, password cocok, akun aktif, dan email sudah terverifikasi.
3. Bila valid, sistem menerbitkan sesi: token akses berumur pendek (15 menit) dan token segar yang selalu berganti setiap kali sesi diperpanjang. Sesi dicatat (perangkat dan alamat IP).
4. Setiap permintaan berikutnya memakai sesi tersebut; perpanjangan dilakukan otomatis sehingga pengguna tidak perlu memasukkan password lagi selama sesi masih berlaku.
5. Logout mencabut sesi di sistem dan menghapus sesi di peramban pengguna.

## Aturan Bisnis

- Password diverifikasi dengan bcrypt; tidak pernah disimpan dalam teks biasa.
- Akun belum terverifikasi atau tidak aktif ditolak saat login.
- Setiap perpanjangan sesi merotasi token segar; token lama langsung tidak berlaku (satu kali pakai). Beberapa permintaan yang berjalan bersamaan memakai hasil perpanjangan yang sama.
- Perubahan password, reset password, penerimaan undangan admin, dan perubahan peran oleh owner mencabut seluruh sesi pengguna dan menaikkan versi token sehingga sesi lama gugur.
- Peran pengguna diambil dari data akun terbaru setiap permintaan, bukan dari isi token.

## Kriteria Penerimaan

- Login dengan password salah, akun belum verifikasi, atau akun nonaktif menghasilkan pesan yang sesuai dan tidak menerbitkan sesi.
- Token segar tidak dapat dipakai dua kali.
- Logout membuat sesi tidak dapat dipakai lagi.
- Perubahan peran/password langsung mematikan sesi lama.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
