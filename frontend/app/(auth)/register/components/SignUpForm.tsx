'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import OtpInput, { type OtpInputRef } from '@/components/ui/OtpInput';
import { apiFetch, safeJson } from '@/lib/api';
import { useAuth, type AuthUser } from '@/lib/auth-context';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60;

export default function SignUpForm() {
  const router = useRouter();
  const { setUserDirect } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);
  const otpRef = useRef<OtpInputRef>(null);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const interval = setInterval(() => setResendTimer((t) => t - 1), 1000);
    return () => clearInterval(interval);
  }, [resendTimer]);

  useEffect(() => {
    if (step === 'otp') otpRef.current?.focusFirst();
  }, [step]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (/^[a-zA-Z\s.\-']*$/.test(e.target.value)) setName(e.target.value);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanEmail || !password) {
      return toast.add({ title: 'Pendaftaran Gagal', description: 'Semua kolom wajib diisi.', type: 'error' });
    }
    if (!/^[^@\s]+@gmail\.com$/i.test(cleanEmail)) {
      return toast.add({
        title: 'Email Tidak Valid',
        description: 'Hanya email @gmail.com yang diperbolehkan.',
        type: 'error',
      });
    }
    if (password.length < 8) {
      return toast.add({
        title: 'Password Lemah',
        description: 'Password minimal terdiri dari 8 karakter.',
        type: 'error',
      });
    }

    setIsLoading(true);
    try {
      const res = await apiFetch('/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama_user: cleanName,
          email: cleanEmail,
          password,
        }),
      });
      const data = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) {
        toast.add({
          title: 'Pendaftaran Gagal',
          description: data.error || 'Terjadi kesalahan saat pendaftaran.',
          type: 'error',
        });
        setIsLoading(false);
        return;
      }

      toast.add({
        title: 'Kode OTP Terkirim',
        description: data.message || 'Cek Mailpit (http://localhost:8025) atau terminal backend.',
        type: 'success',
      });
      setStep('otp');
      setResendTimer(RESEND_COOLDOWN);
    } catch {
      toast.add({
        title: 'Pendaftaran Gagal',
        description: 'Tidak dapat menghubungi server lokal.',
        type: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (isVerifying) return;
    const code = otp.join('');
    if (code.length !== OTP_LENGTH) {
      return toast.add({
        title: 'Kode Tidak Lengkap',
        description: `Masukkan ${OTP_LENGTH} digit kode OTP.`,
        type: 'error',
      });
    }
    setIsVerifying(true);
    try {
      const res = await apiFetch('/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          token: code,
        }),
      });
      const data = await safeJson<{ user?: AuthUser; error?: string }>(res);
      if (!res.ok || !data.user) {
        toast.add({
          title: 'Verifikasi Gagal',
          description: data.error || 'Kode OTP salah atau sudah kadaluarsa.',
          type: 'error',
        });
        setOtp(Array(OTP_LENGTH).fill(''));
        otpRef.current?.focusFirst();
        setIsVerifying(false);
        return;
      }

      setUserDirect(data.user);
      toast.add({
        title: 'Verifikasi Berhasil!',
        description: 'Selamat datang di DapoerDjawa!',
        type: 'success',
      });
      router.push('/');
      router.refresh();
    } catch {
      toast.add({
        title: 'Verifikasi Gagal',
        description: 'Tidak dapat menghubungi server lokal.',
        type: 'error',
      });
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || isVerifying) return;
    setIsVerifying(true);
    try {
      const res = await apiFetch('/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await safeJson<{ error?: string; message?: string }>(res);
      if (!res.ok) {
        toast.add({
          title: 'Gagal Kirim Ulang',
          description: data.error || data.message || 'Coba lagi nanti.',
          type: 'error',
        });
        return;
      }
      toast.add({
        title: 'Kode Terkirim!',
        description: 'Kode OTP baru sudah dikirim ke Mailpit / terminal backend.',
        type: 'success',
      });
      setResendTimer(RESEND_COOLDOWN);
      setOtp(Array(OTP_LENGTH).fill(''));
      otpRef.current?.focusFirst();
    } catch {
      toast.add({
        title: 'Gagal Kirim Ulang',
        description: 'Tidak dapat menghubungi server lokal.',
        type: 'error',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white p-6 shadow-xl md:p-8">
      <AnimatePresence mode="wait">
        {step === 'otp' ? (
          <motion.div
            key="otp"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.25 }}
            className="py-2"
          >
            <div className="text-center mb-6">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <svg className="h-8 w-8 text-amber-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                  />
                </svg>
              </div>
              <h2 className="mb-1 text-xl font-bold text-gray-900">Verifikasi Email</h2>
              <p className="text-sm text-gray-500">Masukkan kode {OTP_LENGTH} digit yang dikirim ke</p>
              <p className="mt-1 text-sm font-bold text-gray-900">{email.trim().toLowerCase()}</p>
            </div>

            <OtpInput
              ref={otpRef}
              length={OTP_LENGTH}
              value={otp}
              onChange={setOtp}
              disabled={isVerifying}
              className="gap-1.5 sm:gap-2 mb-6"
              inputClassName="h-11 w-10 sm:h-12 sm:w-11"
            />

            <Button
              onClick={handleVerifyOtp}
              disabled={isVerifying || otp.join('').length !== OTP_LENGTH}
              className="w-full bg-black text-white hover:bg-gray-800"
            >
              {isVerifying ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Verifikasi'}
            </Button>

            <div className="mt-4 text-center text-sm text-gray-500">
              Tidak menerima kode?{' '}
              {resendTimer > 0 ? (
                <span className="text-gray-400">Kirim ulang dalam {resendTimer}s</span>
              ) : (
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isVerifying}
                  className="font-semibold text-black hover:underline disabled:opacity-50"
                >
                  Kirim Ulang
                </button>
              )}
            </div>

            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setOtp(Array(OTP_LENGTH).fill(''));
                }}
                className="text-xs text-gray-400 hover:text-gray-600 hover:underline"
              >
                Ganti email
              </button>
            </div>

            <p className="mt-4 text-center text-[11px] text-gray-400">
              Mode lokal: buka Mailpit (http://localhost:8025) atau cek log terminal backend.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="register"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.25 }}
          >
            <div className="mb-8 text-center">
              <h1 className="mb-2 text-2xl font-bold">Buat Akun Baru</h1>
              <p className="text-sm text-gray-500">Isi data di bawah untuk membuat akun (@gmail.com)</p>
            </div>
            <form className="space-y-5" onSubmit={handleSignUp}>
              <div className="space-y-2">
                <Label htmlFor="fullname">Nama Lengkap</Label>
                <Input
                  id="fullname"
                  type="text"
                  placeholder="Nama kamu"
                  value={name}
                  onChange={handleNameChange}
                  disabled={isLoading}
                />
              </div>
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
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimal 8 karakter"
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
              <Button type="submit" disabled={isLoading} className="mt-2 w-full bg-black text-white hover:bg-gray-800">
                {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Daftar'}
              </Button>
            </form>
            <div className="mt-8 text-center text-sm text-gray-600">
              Sudah punya akun?{' '}
              <Link href="/login" className="font-semibold text-black hover:underline">
                Masuk
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
