'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff, Key, Loader2, LogOut, Mail, Pencil, Phone, Shield, User, X } from 'lucide-react';

import { apiFetch, safeJson } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { sanitizeInput } from '@/lib/sanitize';
import { toast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';

export default function UserProfile() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [editField, setEditField] = useState<'name' | 'phone' | null>(null);
  const [editValue, setEditValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const handleStartEdit = (field: 'name' | 'phone') => {
    setEditField(field);
    setEditValue(field === 'name' ? user?.nama_user || '' : user?.no_hp || '');
  };

  const handleCancelEdit = () => {
    setEditField(null);
    setEditValue('');
  };

  const handleSaveEdit = async () => {
    if (!user || !editField || isSaving) return;
    const trimmed = editValue.trim();
    if (editField === 'name') {
      if (!trimmed) {
        toast.add({ type: 'error', title: 'Nama tidak boleh kosong' });
        return;
      }
      if (trimmed.length < 2) {
        toast.add({ type: 'error', title: 'Nama minimal 2 karakter' });
        return;
      }
    }
    if (editField === 'phone' && trimmed && !/^(\+62|62|0)[0-9]{8,13}$/.test(trimmed)) {
      toast.add({
        type: 'error',
        title: 'Format nomor HP tidak valid (contoh: 08123456789 atau +628123456789)',
      });
      return;
    }

    setIsSaving(true);
    try {
      const updateData =
        editField === 'name'
          ? { nama_user: sanitizeInput(trimmed) }
          : { no_hp: trimmed };

      const res = await apiFetch('/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      });
      const data = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(data.error || data.message || 'Gagal menyimpan');

      await refreshUser();
      toast.add({
        type: 'success',
        title: `${editField === 'name' ? 'Nama' : 'Nomor HP'} berhasil diperbarui`,
      });
      setEditField(null);
      setEditValue('');
    } catch (err) {
      toast.add({
        type: 'error',
        title: err instanceof Error ? err.message : 'Gagal menyimpan perubahan',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (isSavingPassword) return;
    if (!currentPassword.trim()) {
      toast.add({ type: 'error', title: 'Kata sandi saat ini tidak boleh kosong' });
      return;
    }
    if (!newPassword.trim()) {
      toast.add({ type: 'error', title: 'Kata sandi baru tidak boleh kosong' });
      return;
    }
    if (newPassword.length < 8) {
      toast.add({ type: 'error', title: 'Kata sandi minimal 8 karakter' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.add({ type: 'error', title: 'Konfirmasi kata sandi tidak cocok' });
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await apiFetch('/auth/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(data.error || data.message || 'Gagal mengubah kata sandi');

      toast.add({ type: 'success', title: 'Kata sandi berhasil diubah' });
      setShowPasswordForm(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.add({
        type: 'error',
        title: err instanceof Error ? err.message : 'Gagal mengubah kata sandi.',
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await logout();
    toast.add({ type: 'success', title: 'Berhasil Keluar', description: 'Anda telah keluar dari akun.' });
    router.replace('/login');
  };

  const getRoleBadgeStyle = (role: string) => {
    const r = role.toLowerCase();
    if (r === 'owner') return 'border-purple-200 bg-purple-50 text-purple-700';
    if (r === 'admin') return 'border-red-200 bg-red-50 text-red-600';
    return 'border-green-200 bg-green-50 text-green-600';
  };

  if (authLoading) {
    return (
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white p-6 shadow-xl md:p-8 animate-shimmer">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 h-24 w-24 rounded-full bg-gray-200" />
          <div className="mx-auto mb-3 h-6 w-48 rounded-md bg-gray-200" />
          <div className="mx-auto h-4 w-64 max-w-full rounded-md bg-gray-100" />
        </div>
        <div className="h-14 w-full rounded-xl bg-gray-200" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center p-10">
        <p className="mb-4 text-sm text-gray-500">Sesi login tidak ditemukan.</p>
        <Button onClick={() => router.replace('/login')} className="bg-black text-white hover:bg-gray-800">
          Kembali ke Login
        </Button>
      </div>
    );
  }

  const renderField = (
    icon: React.ReactNode,
    label: string,
    value: string,
    field?: 'name' | 'phone',
    hasBorder = true,
  ) => {
    const isEditing = editField === field;
    return (
      <div className={`flex items-center gap-4 ${hasBorder ? 'border-b border-gray-200 pb-3' : ''}`}>
        <div className="shrink-0 text-gray-400">{icon}</div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{label}</p>
          {isEditing ? (
            <div className="mt-1 flex items-center gap-2">
              <input
                type={field === 'phone' ? 'tel' : 'text'}
                maxLength={field === 'phone' ? 20 : 100}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveEdit();
                  if (e.key === 'Escape') handleCancelEdit();
                }}
                className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-900 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                placeholder={field === 'phone' ? '08xxxxxxxxxx' : 'Masukkan nama'}
                autoFocus
              />
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSaving}
                aria-label="Simpan perubahan"
                className="rounded-lg bg-amber-600 p-1.5 text-white transition hover:bg-amber-700 disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                aria-label="Batal edit"
                className="rounded-lg bg-gray-200 p-1.5 text-gray-600 transition hover:bg-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="mt-0.5 flex items-center gap-2">
              <p
                className={`text-base ${field ? 'font-bold' : 'font-semibold'} ${
                  value ? 'text-gray-900' : 'text-gray-400 italic'
                } ${!field ? 'break-all' : 'wrap-break-word'}`}
              >
                {value || (field === 'phone' ? 'Belum diatur' : value)}
              </p>
              {field && (
                <button
                  type="button"
                  onClick={() => handleStartEdit(field)}
                  aria-label={`Edit ${label}`}
                  className="rounded-md p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-gray-100 bg-white p-6 shadow-xl md:p-8">
      <div className="mb-8 text-center">
        {user.avatar_url ? (
          <div className="relative mx-auto mb-4 h-24 w-24">
            <Image
              src={user.avatar_url}
              alt={`Foto profil ${user.nama_user}`}
              fill
              loading="eager"
              sizes="96px"
              className="rounded-full border-4 border-gray-100 object-cover shadow-md"
            />
          </div>
        ) : (
          <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full border-4 border-gray-100 bg-gray-900 text-white shadow-md">
            <User className="h-12 w-12" />
          </div>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">Profil Akun Anda</h1>
        <p className="mt-1 text-sm text-gray-500">Detail informasi akun DapoerDjawa aktif</p>
      </div>

      <div className="mb-8 space-y-4 rounded-2xl border border-gray-100 bg-gray-50 p-5">
        {renderField(<User className="h-5 w-5" />, 'Nama Lengkap', user.nama_user, 'name')}
        {renderField(<Mail className="h-5 w-5" />, 'Alamat Email', user.email)}
        {renderField(<Phone className="h-5 w-5" />, 'Nomor HP', user.no_hp || '', 'phone')}
        <div className="flex items-center gap-4">
          <Shield className="h-5 w-5 shrink-0 text-gray-400" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Hak Akses</p>
            <span
              className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${getRoleBadgeStyle(
                user.role,
              )}`}
            >
              {user.role}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {showPasswordForm ? (
          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 space-y-3">
            <p className="text-sm font-bold text-gray-900">Ubah Kata Sandi</p>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Kata sandi saat ini"
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
            />
            <div className="relative">
              <input
                type={showNewPw ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Kata sandi baru (min. 8 karakter)"
                className="w-full rounded-lg border border-gray-300 px-3 py-2.5 pr-10 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
              />
              <button
                type="button"
                onClick={() => setShowNewPw(!showNewPw)}
                aria-label={showNewPw ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="relative">
              <input
                type={showConfirmPw ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Konfirmasi kata sandi baru"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleChangePassword();
                }}
                className="w-full rounded-lg border border-gray-300 px-3 py-2.5 pr-10 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw(!showConfirmPw)}
                aria-label={showConfirmPw ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={handleChangePassword}
                disabled={isSavingPassword}
                className="flex-1 bg-black text-white hover:bg-gray-800 rounded-xl text-sm"
              >
                {isSavingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Simpan Kata Sandi'}
              </Button>
              <Button
                onClick={() => {
                  setShowPasswordForm(false);
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                variant="outline"
                className="rounded-xl text-sm"
              >
                Batal
              </Button>
            </div>
          </div>
        ) : (
          <Button
            onClick={() => setShowPasswordForm(true)}
            variant="outline"
            className="flex w-full items-center justify-center gap-2 rounded-xl py-6 text-base font-bold border-gray-300 hover:bg-gray-50"
          >
            <Key className="h-5 w-5" /> Ubah Kata Sandi
          </Button>
        )}
        <Button
          onClick={handleLogout}
          variant="destructive"
          disabled={isLoggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl py-6 text-base font-bold"
        >
          {isLoggingOut ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" /> Keluar...
            </>
          ) : (
            <>
              <LogOut className="h-5 w-5" /> Keluar dari Akun
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
