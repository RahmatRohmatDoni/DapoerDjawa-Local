'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { apiFetch, safeJson } from '@/lib/api';
import { useAuth, type AuthUser } from '@/lib/auth-context';

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUserDirect } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    if (!email || !password) {
      return toast.add({
        type: 'error',
        title: 'Ups, Perhatian!',
        description: 'Email dan Password wajib diisi.',
      });
    }

    setIsLoading(true);
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const data = await safeJson<{ user?: AuthUser; error?: string }>(res);

      if (!res.ok || !data.user) {
        toast.add({
          type: 'error',
          title: 'Login Gagal',
          description: data.error || 'Email atau Password salah.',
        });
        setIsLoading(false);
        return;
      }

      setUserDirect(data.user);
      const rawRedirect = searchParams.get('redirect');
      const safeRedirect =
        rawRedirect &&
        rawRedirect.startsWith('/') &&
        !rawRedirect.startsWith('//') &&
        !rawRedirect.includes('\\')
          ? rawRedirect
          : '/';
      toast.add({
        type: 'success',
        title: 'Login Berhasil!',
        description: 'Selamat datang kembali!',
      });
      router.push(safeRedirect);
      router.refresh();
    } catch {
      toast.add({
        type: 'error',
        title: 'Login Gagal',
        description: 'Tidak dapat menghubungi server lokal. Pastikan backend berjalan.',
      });
      setIsLoading(false);
    }
  };

  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white p-6 shadow-xl md:p-8 animate-[fade-in-up_0.4s_ease-out_both]">
      <div className="mb-8 text-center">
        <h1 className="mb-2 text-2xl font-bold">Masuk ke Akun Anda</h1>
        <p className="text-sm text-gray-500">Masukkan email untuk melanjutkan</p>
      </div>
      <form className="space-y-5" onSubmit={handleLogin}>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="nama@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isLoading}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-sm text-gray-500 transition-colors hover:text-black hover:underline"
            >
              Lupa password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              tabIndex={-1}
              aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <Button
          type="submit"
          disabled={isLoading}
          className="mt-2 w-full bg-black text-white hover:bg-gray-800"
        >
          {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Masuk'}
        </Button>
      </form>
      <div className="mt-8 text-center text-sm text-gray-600">
        Belum punya akun?{' '}
        <Link href="/register" className="font-semibold text-black hover:underline">
          Daftar
        </Link>
      </div>
    </div>
  );
}
