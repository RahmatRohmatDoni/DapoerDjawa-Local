# PRD-019 — Manajemen Hero Banner

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-019` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Owner, Sistem. |

## Ringkasan

Owner mengelola banner hero yang tampil di beranda.

## Alur Bisnis

1. Owner membuka tab Pengaturan > Banner: daftar banner (judul, gambar, aktif, urutan).
2. Tambah: mengisi judul, subjudul (opsional), gambar, tautan tujuan (opsional), kode promo terkait (opsional), teks tombol (bawaan "Belanja Sekarang"), urutan, status aktif.
3. Edit/Hapus dengan konfirmasi.
4. Banner aktif tampil di hero carousel beranda sesuai urutan.

## Aturan Bisnis

- Hanya Owner yang dapat mengelola banner.
- Judul dan gambar wajib; urutan berupa angka; status aktif menentukan tampil/tidak.
- Semua perubahan dicatat di audit log (create_banner, update_banner, delete_banner).
- Hanya basis data banner yang dipakai beranda; banner nonaktif tidak ditampilkan.

## Kriteria Penerimaan

- Banner baru langsung tampil (bila aktif) di beranda sesuai urutan.
- Menonaktifkan banner menyembunyikannya tanpa menghapus data.
- Mutasi tercatat di audit.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
