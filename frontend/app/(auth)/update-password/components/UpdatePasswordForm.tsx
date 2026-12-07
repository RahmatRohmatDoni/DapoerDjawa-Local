'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { apiFetch, safeJson } from '@/lib/api';

export default function UpdatePasswordForm() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;

    const verifyToken = async () => {
      try {
        const url = new URL(window.location.href);
        const rawToken = url.searchParams.get('token')?.trim() || '';
        if (!rawToken) {
          toast.add({
            type: 'error',
            title: 'Akses Ditolak',
            description: 'Link reset password tidak valid. Silakan minta link baru.',
          });
          if (mountedRef.current) router.replace('/forgot-password');
          return;
        }

        const res = await apiFetch(
          `/auth/reset-password/verify?token=${encodeURIComponent(rawToken)}`,
          { method: 'GET' },
        );
        const data = await safeJson<{ valid?: boolean; error?: string }>(res);
        if (!res.ok || !data.valid) {
          throw new Error(data.error || 'Link reset password tidak valid atau kedaluwarsa.');
        }

        if (mountedRef.current) {
          setToken(rawToken);
          setIsAuthorized(true);
        }
      } catch (err: unknown) {
        if (mountedRef.current) {
          toast.add({
            type: 'error',
            title: 'Gagal Verifikasi',
            description:
              err instanceof Error ? err.message : 'Link reset password ini sudah tidak berlaku.',
          });
          router.replace('/forgot-password');
        }
      }
    };

    if (!startedRef.current) {
      startedRef.current = true;
      void verifyToken();
    }

    return () => {
      mountedRef.current = false;
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, [router]);

  const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading) return;

    if (!password || !confirmPassword) {
      return toast.add({
        type: 'error',
        title: 'Kolom Kosong',
        description: 'Harap isi kata sandi baru dan konfirmasinya.',
      });
    }
    if (password.length < 8) {
      return toast.add({
        type: 'error',
        title: 'Kata Sandi Lemah',
        description: 'Kata sandi harus terdiri dari minimal 8 karakter.',
      });
    }
    if (password !== confirmPassword) {
      return toast.add({
        type: 'error',
        title: 'Kata Sandi Tidak Cocok',
        description: 'Kata sandi baru dan konfirmasi kata sandi tidak sama.',
      });
    }

    setIsLoading(true);
    try {
      const res = await apiFetch('/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) {
        toast.add({
          type: 'error',
          title: 'Gagal Mengubah Sandi',
          description: data.error || 'Gagal mengubah kata sandi.',
        });
        setIsLoading(false);
        return;
      }

      toast.add({
        type: 'success',
        title: 'Berhasil!',
        description: data.message || 'Kata sandi Anda telah diperbarui. Silakan login kembali.',
      });
      setPassword('');
      setConfirmPassword('');
      redirectTimerRef.current = setTimeout(() => router.replace('/login'), 1000);
    } catch {
      toast.add({ type: 'error', title: 'Gagal Mengubah Sandi', description: 'Server tidak dapat dijangkau.' });
      setIsLoading(false);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="flex flex-col items-center justify-center p-10">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
        <p className="mt-4 text-sm text-gray-500">Memverifikasi akses keamanan...</p>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white p-6 shadow-xl md:p-8">
      <div className="mb-8 text-center">
        <h1 className="mb-2 text-2xl font-bold">Buat Kata Sandi Baru</h1>
        <p className="text-sm text-gray-500">Silakan masukkan kata sandi baru untuk akun Anda.</p>
      </div>

      <form className="space-y-5" onSubmit={handleUpdatePassword}>
        <div className="space-y-2">
          <Label htmlFor="password">Kata Sandi Baru</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Minimal 8 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              autoComplete="new-password"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Konfirmasi Kata Sandi</Label>
          <div className="relative">
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              placeholder="Ketik ulang kata sandi baru"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isLoading}
              autoComplete="new-password"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              tabIndex={-1}
            >
              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" disabled={isLoading} className="mt-4 w-full bg-black text-white hover:bg-gray-800">
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Menyimpan...
            </>
          ) : (
            'Simpan Kata Sandi'
          )}
        </Button>
      </form>
    </div>
  );
}
