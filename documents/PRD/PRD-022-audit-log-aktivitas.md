# PRD-022 — Audit Log Aktivitas

| Atribut | Keterangan |
| --- | --- |
| **Kode PRD** | `PRD-022` |
| **Versi** | 1.4 |
| **Tanggal** | 29 Desember 2026 |
| **Aktor** | Owner, Sistem. |

## Ringkasan

Seluruh aktivitas administratif tercatat dan dapat ditelusuri Owner.

## Alur Bisnis

1. Owner membuka tab Log Aktivitas: daftar log 5 kolom (Waktu, Pengguna, Aksi, Entitas, Detail).
2. Owner memfilter berdasarkan entity_type: order, product, admin, promo, banner (semua/ salah satu); pencarian entity_type tidak membedakan huruf besar/kecil; nilai di luar daftar ditolak.
3. Owner berpindah halaman (bawaan 50 per halaman, maksimal 100).

## Aturan Bisnis

- Aksi yang dicatat: create_admin, update_admin_name, delete_admin, update_order_status, create_shipment, create_product, update_product, delete_product, create_banner, update_banner, delete_banner, create_promo, update_promo, delete_promo.
- Isi log: pengguna (id, email, peran), aksi, tipe & id entitas, detail (objek data), waktu.
- Pencatatan bersifat fire-and-forget: kegagalan menulis log tidak menggagalkan operasi utama.
- Hanya Owner yang dapat membaca audit log.

## Kriteria Penerimaan

- Filter entity_type menyaring data dengan benar; nilai tak dikenal ditolak.
- Pagination menghitung total halaman dengan benar.
- Operasi tetap berhasil walau pencatatan log gagal.

---

[← Kembali ke PRD Lengkap](./PRD%20-%20DapoerDjawa%20Lengkap.md)
