'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle, Loader2, MapPin, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';

import { apiFetch, safeJson } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { sanitizeInput } from '@/lib/sanitize';
import { toast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/button';

type DestinationResult = { id: string; name: string; label?: string };

type Address = {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  street: string;
  postal_code: string;
  destination_id: string;
  destination_label: string;
  is_default: boolean;
};

type FormData = Omit<Address, 'id' | 'is_default'>;

const emptyForm: FormData = {
  label: 'Rumah',
  recipient_name: '',
  phone: '',
  street: '',
  postal_code: '',
  destination_id: '',
  destination_label: '',
};

export default function AddressBook() {
  const confirm = useConfirm();
  const { user, loading: authLoading } = useAuth();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);

  const [destKeyword, setDestKeyword] = useState('');
  const [debouncedDestKeyword, setDebouncedDestKeyword] = useState('');
  const [destResults, setDestResults] = useState<DestinationResult[]>([]);
  const [isSearchingDest, setIsSearchingDest] = useState(false);
  const [showDestDropdown, setShowDestDropdown] = useState(false);
  const destDropdownRef = useRef<HTMLDivElement>(null);

  const loadAddresses = useCallback(async () => {
    if (authLoading) return;
    if (!user) {
      setIsLoading(false);
      return;
    }
    try {
      const res = await apiFetch('/addresses', { method: 'GET' });
      const data = await safeJson<{ data?: Address[]; error?: string; message?: string }>(res, { data: [] });
      if (!res.ok) {
        toast.add({
          type: 'error',
          title: 'Gagal memuat buku alamat',
          description: data.error || data.message || 'Silakan coba lagi.',
        });
        return;
      }
      setAddresses(data.data || []);
    } catch {
      toast.add({
        type: 'error',
        title: 'Gagal memuat buku alamat',
        description: 'Tidak dapat menghubungi server lokal.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAddresses();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAddresses]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedDestKeyword(destKeyword), 400);
    return () => clearTimeout(timer);
  }, [destKeyword]);

  useEffect(() => {
    const controller = new AbortController();
    const searchAreas = async () => {
      if (debouncedDestKeyword.length < 3 || !showDestDropdown) {
        setDestResults([]);
        return;
      }
      setIsSearchingDest(true);
      try {
        const res = await apiFetch(
          `/shipping/areas?search=${encodeURIComponent(debouncedDestKeyword)}`,
          { signal: controller.signal },
          15000,
        );
        const result = await safeJson<{ data?: DestinationResult[] }>(res);
        if (!controller.signal.aborted) {
          setDestResults(res.ok && result.data ? result.data : []);
        }
      } catch {
        if (!controller.signal.aborted) setDestResults([]);
      } finally {
        if (!controller.signal.aborted) setIsSearchingDest(false);
      }
    };
    const timer = window.setTimeout(() => {
      void searchAreas();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [debouncedDestKeyword, showDestDropdown]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (destDropdownRef.current && !destDropdownRef.current.contains(e.target as Node)) {
        setShowDestDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectDestination = (dest: DestinationResult) => {
    const label = dest.label || dest.name;
    setForm({ ...form, destination_id: dest.id, destination_label: label });
    setDestKeyword(label);
    setShowDestDropdown(false);
  };

  const handleEdit = (addr: Address) => {
    setEditingId(addr.id);
    setForm({
      label: addr.label,
      recipient_name: addr.recipient_name,
      phone: addr.phone,
      street: addr.street,
      postal_code: addr.postal_code,
      destination_id: addr.destination_id,
      destination_label: addr.destination_label,
    });
    setDestKeyword(addr.destination_label || '');
    setShowDestDropdown(false);
    setShowForm(true);
  };

  const handleAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDestKeyword('');
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setDestKeyword('');
    setShowDestDropdown(false);
  };

  const handleSave = async () => {
    if (!user || isSaving) return;
    const recipientName = sanitizeInput(form.recipient_name).trim();
    const phone = form.phone.trim();
    const street = sanitizeInput(form.street).trim();
    const postalCode = form.postal_code.trim();
    const destinationId = form.destination_id.trim();
    const destinationLabel = sanitizeInput(form.destination_label).trim();

    if (
      !recipientName ||
      !phone ||
      !street ||
      !postalCode ||
      !destinationLabel ||
      !destinationId
    ) {
      toast.add({ type: 'error', title: 'Semua kolom wajib diisi (termasuk kecamatan tujuan)' });
      return;
    }
    if (recipientName.length < 3 || !/^[a-zA-Z\s.'\-]+$/.test(recipientName)) {
      toast.add({
        type: 'error',
        title: 'Nama penerima minimal 3 karakter dan hanya boleh huruf, spasi, titik, atau tanda hubung',
      });
      return;
    }
    if (!/^(\+62|62|0)[0-9]{8,13}$/.test(phone)) {
      toast.add({
        type: 'error',
        title: 'Format nomor HP tidak valid (contoh: 08123456789)',
      });
      return;
    }
    if (street.length < 10) {
      toast.add({
        type: 'error',
        title: 'Alamat terlalu singkat, minimal 10 karakter (lengkapi detail jalan/blok)',
      });
      return;
    }
    if (!/^[0-9]{5}$/.test(postalCode)) {
      toast.add({
        type: 'error',
        title: 'Kode pos harus 5 digit angka',
      });
      return;
    }

    setIsSaving(true);
    try {
      const sanitizedForm = {
        label: sanitizeInput(form.label).slice(0, 50) || 'Rumah',
        recipient_name: recipientName.slice(0, 100),
        phone: phone.slice(0, 20),
        street: street.slice(0, 500),
        postal_code: postalCode.slice(0, 5),
        destination_id: destinationId,
        destination_label: destinationLabel.slice(0, 200),
      };

      const res = editingId
        ? await apiFetch(`/addresses/${editingId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sanitizedForm),
          })
        : await apiFetch('/addresses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sanitizedForm),
          });

      const data = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(data.error || data.message || 'Gagal menyimpan alamat');

      toast.add({
        type: 'success',
        title: editingId ? 'Alamat berhasil diperbarui' : 'Alamat berhasil ditambahkan',
      });
      handleCancel();
      await loadAddresses();
    } catch (err) {
      toast.add({
        type: 'error',
        title: err instanceof Error ? err.message : 'Gagal menyimpan alamat',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user || deletingId) return;
    const confirmed = await confirm({
      title: 'Hapus Alamat?',
      description: 'Alamat yang dihapus tidak dapat dikembalikan.',
      confirmLabel: 'Hapus',
      variant: 'danger',
    });
    if (!confirmed) return;
    setDeletingId(id);
    try {
      const res = await apiFetch(`/addresses/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await safeJson<{ error?: string; message?: string }>(res);
        toast.add({ type: 'error', title: data.error || data.message || 'Gagal menghapus alamat' });
        return;
      }
      toast.add({ type: 'success', title: 'Alamat dihapus' });
      await loadAddresses();
    } catch {
      toast.add({
        type: 'error',
        title: 'Gagal menghapus alamat',
        description: 'Tidak dapat menghubungi server lokal.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleSetDefault = async (id: string) => {
    if (!user || settingDefaultId) return;
    setSettingDefaultId(id);
    try {
      const res = await apiFetch(`/addresses/${id}/default`, { method: 'PATCH' });
      if (!res.ok) throw new Error('Gagal mengubah alamat utama');
      toast.add({ type: 'success', title: 'Alamat utama diperbarui' });
      await loadAddresses();
    } catch {
      toast.add({ type: 'error', title: 'Gagal mengubah alamat utama' });
    } finally {
      setSettingDefaultId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-6 shadow-xl md:p-8 animate-shimmer">
        <div className="h-6 w-40 rounded bg-gray-200 mb-4" />
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-gray-100" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-6 shadow-xl md:p-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-gray-700" />
          <h2 className="text-lg font-bold text-gray-900">Buku Alamat</h2>
        </div>
        {!showForm && (
          <Button onClick={handleAdd} size="sm" className="bg-black text-white hover:bg-gray-800 gap-1.5 rounded-xl text-xs">
            <Plus className="h-3.5 w-3.5" /> Tambah
          </Button>
        )}
      </div>

      {showForm && (
        <div className="mb-6 space-y-3 rounded-2xl border border-gray-200 bg-gray-50 p-4">
          <div>
            <label className="text-xs font-semibold text-gray-500">Label Alamat</label>
            <div className="flex gap-2 mt-1">
              {['Rumah', 'Kantor', 'Lainnya'].map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setForm({ ...form, label: l })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    form.label === l ? 'bg-black text-white' : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">Nama Penerima</label>
            <input
              value={form.recipient_name}
              maxLength={100}
              onChange={(e) => setForm({ ...form, recipient_name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
              placeholder="Nama lengkap penerima"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">Nomor HP</label>
            <input
              value={form.phone}
              maxLength={20}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
              placeholder="08xxxxxxxxxx"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500">Alamat Lengkap</label>
            <textarea
              value={form.street}
              maxLength={500}
              onChange={(e) => setForm({ ...form, street: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black resize-none"
              placeholder="Jl. Merdeka No. 123, RT/RW..."
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-500">Kode Pos</label>
              <input
                value={form.postal_code}
                onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
                maxLength={5}
                inputMode="numeric"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                placeholder="76114"
              />
            </div>
          </div>
          <div className="relative" ref={destDropdownRef}>
            <label className="text-xs font-semibold text-gray-500">Kecamatan / Kota Tujuan</label>
            <div className="relative mt-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                placeholder="Ketik minimal 3 huruf (misal: Balikpapan, Tebet)..."
                value={destKeyword}
                onChange={(e) => {
                  setDestKeyword(e.target.value);
                  setShowDestDropdown(true);
                  if (form.destination_id) {
                    setForm({ ...form, destination_id: '', destination_label: '' });
                  }
                }}
                onFocus={() => setShowDestDropdown(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setShowDestDropdown(false);
                }}
                className={`w-full pl-9 pr-9 py-2 rounded-lg border text-sm focus:outline-none focus:ring-1 focus:ring-black transition-colors ${
                  form.destination_id ? 'border-green-500 bg-green-50/50 text-green-900 font-medium' : 'border-gray-300'
                }`}
              />
              {isSearchingDest && (
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                  <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                </div>
              )}
              {form.destination_id && !isSearchingDest && (
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                </div>
              )}
            </div>
            {showDestDropdown && destKeyword.length >= 3 && (
              <ul className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-40 overflow-y-auto">
                {isSearchingDest || destKeyword !== debouncedDestKeyword ? (
                  <li className="px-4 py-4 text-center text-xs text-gray-500 flex flex-col items-center gap-1">
                    <Loader2 className="h-4 w-4 animate-spin text-gray-400" /> Mencari...
                  </li>
                ) : destResults.length ? (
                  destResults.map((res) => (
                    <li
                      key={res.id}
                      onClick={() => handleSelectDestination(res)}
                      className="px-3 py-2 hover:bg-gray-50 cursor-pointer border-b border-gray-100 text-sm font-medium text-gray-800"
                    >
                      {res.label || res.name}
                    </li>
                  ))
                ) : (
                  <li className="px-4 py-3 text-center text-xs text-gray-500">Kecamatan tidak ditemukan.</li>
                )}
              </ul>
            )}
          </div>
          <div className="flex gap-2 pt-2">
            <Button onClick={handleSave} disabled={isSaving} className="flex-1 bg-black text-white hover:bg-gray-800 rounded-xl text-sm">
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingId ? 'Simpan Perubahan' : 'Tambah Alamat'}
            </Button>
            <Button onClick={handleCancel} variant="outline" className="rounded-xl text-sm">
              Batal
            </Button>
          </div>
        </div>
      )}

      {addresses.length === 0 && !showForm ? (
        <div className="text-center py-8">
          <MapPin className="mx-auto h-10 w-10 text-gray-300 mb-3" />
          <p className="text-sm text-gray-500">Belum ada alamat tersimpan.</p>
          <p className="text-xs text-gray-400 mt-1">Tambahkan alamat untuk mempercepat checkout.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`rounded-xl border p-4 transition ${
                addr.is_default ? 'border-black bg-gray-50' : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-bold text-gray-700">{addr.label}</span>
                  {addr.is_default && (
                    <span className="flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">
                      <Star className="h-3 w-3" /> Utama
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {!addr.is_default && (
                    <button
                      type="button"
                      disabled={settingDefaultId === addr.id}
                      onClick={() => handleSetDefault(addr.id)}
                      className="rounded-md p-2 text-gray-400 hover:bg-gray-100 hover:text-amber-600 disabled:opacity-50"
                      title="Jadikan alamat utama"
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleEdit(addr)}
                    className="rounded-md p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                    title="Edit alamat"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === addr.id}
                    onClick={() => handleDelete(addr.id)}
                    className="rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-50"
                    title="Hapus alamat"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-sm font-semibold text-gray-900">{addr.recipient_name}</p>
              <p className="text-xs text-gray-500 mt-0.5">{addr.phone}</p>
              <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                {addr.street}, {addr.destination_label} {addr.postal_code}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
