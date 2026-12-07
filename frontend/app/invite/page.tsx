'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { apiFetch, safeJson } from '@/lib/api';
import { useAuth, type AuthUser } from '@/lib/auth-context';

type AccessState = 'checking' | 'allowed' | 'invalid';

export default function InvitePage() {
  const router = useRouter();
  const { setUserDirect } = useAuth();
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [accessState, setAccessState] = useState<AccessState>('checking');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const startedRef = useRef(false);
  const mountedRef = useRef(true);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    const verifyInvite = async () => {
      try {
        setAccessState('checking');
        setError('');
        const url = new URL(window.location.href);
        const rawToken = url.searchParams.get('token')?.trim() || '';
        if (!rawToken) {
          throw new Error('Token invitation tidak ditemukan. Buka ulang link invitation terbaru.');
        }

        const res = await apiFetch(`/auth/invite/verify?token=${encodeURIComponent(rawToken)}`, {
          method: 'GET',
        });
        const data = await safeJson<{ valid?: boolean; email?: string; error?: string }>(res);
        if (!res.ok || !data.valid || !data.email) {
          throw new Error(data.error || 'Link invitation tidak valid atau sudah kedaluwarsa.');
        }

        if (mountedRef.current) {
          setToken(rawToken);
          setEmail(data.email);
          setAccessState('allowed');
        }
      } catch (err: unknown) {
        if (mountedRef.current) {
          setAccessState('invalid');
          setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memverifikasi invitation.');
        }
      }
    };

    if (!startedRef.current) {
      startedRef.current = true;
      void verifyInvite();
    }

    return () => {
      mountedRef.current = false;
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (password.length < 8) return setError('Password minimal 8 karakter.');
    if (password !== confirmPassword) return setError('Password dan konfirmasi password tidak sama.');

    try {
      setSaving(true);
      const res = await apiFetch('/auth/invite/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await safeJson<{ user?: AuthUser; error?: string }>(res);
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Gagal mengatur password.');
      }
      setUserDirect(data.user);
      setSuccess('Password berhasil dibuat. Mengarahkan ke dashboard...');
      redirectTimerRef.current = setTimeout(() => router.replace('/dashboard'), 1000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat password.');
    } finally {
      setSaving(false);
    }
  };

  if (accessState === 'checking') return <CheckingView />;
  if (accessState === 'invalid') return <InvalidView error={error} />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-green-50">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-7 w-7 text-green-600">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Lengkapi Akun Anda</h1>
          <p className="mt-2 text-sm text-gray-500">Buat password untuk menyelesaikan pendaftaran akun admin Anda.</p>
        </div>

        <div className="mb-6">
          <label htmlFor="email" className="mb-2 block text-sm font-medium text-gray-700">Email</label>
          <input id="email" type="email" value={email} disabled className="w-full rounded-lg border border-gray-200 bg-gray-100 px-4 py-3 text-sm text-gray-600 outline-none" />
        </div>

        {error && <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-700">{error}</div>}
        {success && <div className="mb-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm leading-5 text-green-700">{success}</div>}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-gray-700">Password Baru</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                autoComplete="new-password"
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 pr-10 text-sm text-gray-900 outline-none transition focus:border-black focus:ring-1 focus:ring-black disabled:bg-gray-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium text-gray-700">Konfirmasi Password</label>
            <div className="relative">
              <input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Masukkan ulang password"
                autoComplete="new-password"
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 pr-10 text-sm text-gray-900 outline-none transition focus:border-black focus:ring-1 focus:ring-black disabled:bg-gray-100"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                tabIndex={-1}
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-black px-4 py-3 text-sm font-medium text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Menyimpan Password...' : 'Atur Password'}
          </button>
        </form>
      </div>
    </main>
  );
}

function CheckingView() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col items-center justify-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-black" />
          <p className="text-sm text-gray-600">Memverifikasi invitation...</p>
        </div>
      </div>
    </main>
  );
}

function InvalidView({ error }: { error: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm text-center">
        <h1 className="text-2xl font-bold text-gray-900">Invitation Tidak Valid</h1>
        <p className="mt-3 text-sm leading-6 text-gray-500">
          {error || 'Link invitation tidak valid atau sudah kedaluwarsa.'}
        </p>
      </div>
    </main>
  );
}
