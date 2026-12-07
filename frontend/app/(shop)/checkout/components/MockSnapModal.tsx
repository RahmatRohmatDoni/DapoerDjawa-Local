'use client';

import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  QrCode,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { apiFetch, safeJson } from '@/lib/api';

interface MockSnapModalProps {
  open: boolean;
  orderId: string;
  invoiceNumber?: string | null;
  grossAmount: number;
  onSuccess: () => void | Promise<void>;
  onPending: () => void | Promise<void>;
  onExpired: () => void | Promise<void>;
  onClose: () => void;
}

const PAYMENT_METHODS = [
  { id: 'qris', label: 'QRIS (Instan)', sub: 'Scan simulasi QR lokal', icon: QrCode },
  { id: 'bca_va', label: 'BCA Virtual Account', sub: 'VA 8801 0812 3456 7890', icon: Building2 },
  { id: 'bni_va', label: 'BNI Virtual Account', sub: 'VA 8277 0812 3456 7890', icon: Building2 },
  { id: 'gopay', label: 'GoPay / E-Wallet', sub: 'Pembayaran instan lokal', icon: Wallet },
] as const;

export default function MockSnapModal({
  open,
  orderId,
  invoiceNumber,
  grossAmount,
  onSuccess,
  onPending,
  onExpired,
  onClose,
}: MockSnapModalProps) {
  const [selectedMethod, setSelectedMethod] = useState<string>('qris');
  const [submittingAction, setSubmittingAction] = useState<'settlement' | 'pending' | 'expire' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSimulate = async (status: 'settlement' | 'pending' | 'expire') => {
    if (submittingAction) return;
    setSubmittingAction(status);
    setErrorMsg(null);
    try {
      const res = await apiFetch(
        '/payment/mock/simulate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_id: orderId,
            status,
            payment_type: selectedMethod,
          }),
        },
        15000,
      );
      const data = await safeJson<{ success?: boolean; error?: string; message?: string }>(res);
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Simulasi pembayaran gagal.');
      }

      if (status === 'settlement') {
        await onSuccess();
      } else if (status === 'pending') {
        await onPending();
      } else {
        await onExpired();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat simulasi pembayaran.');
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !submittingAction) {
          onClose();
        }
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-lg w-[95vw] rounded-2xl p-0 overflow-hidden bg-white">
        <DialogHeader className="bg-gray-900 text-white px-6 py-5 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 border border-amber-400/30">
              <ShieldCheck className="h-3.5 w-3.5" /> Mode Simulasi Lokal (Offline)
            </span>
            <button
              type="button"
              onClick={onClose}
              disabled={!!submittingAction}
              aria-label="Tutup jendela pembayaran"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-300 hover:bg-white/10 hover:text-white transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <DialogTitle className="mt-2 text-xl font-extrabold text-white flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-amber-400" />
            Pembayaran DapoerDjawa
          </DialogTitle>
          <DialogDescription className="text-gray-300 text-xs mt-1">
            Invoice: <span className="font-mono font-semibold text-white">{invoiceNumber || orderId.slice(0, 8).toUpperCase()}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="p-6 space-y-5">
          <div className="rounded-xl bg-gray-50 border border-gray-100 p-4 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-600">Total Tagihan</span>
            <span className="text-2xl font-black text-gray-900">
              Rp{Math.max(0, Math.round(grossAmount)).toLocaleString('id-ID')}
            </span>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5">
              Pilih Metode Pembayaran Simulasi
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PAYMENT_METHODS.map((method) => {
                const Icon = method.icon;
                const active = selectedMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    disabled={!!submittingAction}
                    onClick={() => setSelectedMethod(method.id)}
                    className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition ${
                      active
                        ? 'border-black bg-gray-50 ring-1 ring-black'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className={`rounded-lg p-2 ${active ? 'bg-black text-white' : 'bg-gray-100 text-gray-600'}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">{method.label}</p>
                      <p className="text-[11px] text-gray-500 truncate mt-0.5">{method.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={!!submittingAction}
              onClick={() => void handleSimulate('settlement')}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 text-sm transition shadow-sm disabled:opacity-60"
            >
              {submittingAction === 'settlement' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Bayar Sekarang (Simulasi Lunas)
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!!submittingAction}
                onClick={() => void handleSimulate('pending')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold py-2.5 px-3 text-xs transition disabled:opacity-60"
              >
                {submittingAction === 'pending' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                Simulasi Pending
              </button>

              <button
                type="button"
                disabled={!!submittingAction}
                onClick={() => void handleSimulate('expire')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold py-2.5 px-3 text-xs transition disabled:opacity-60"
              >
                {submittingAction === 'expire' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                Batalkan / Expire
              </button>
            </div>
          </div>

          <p className="text-[11px] text-center text-gray-400">
            Pembayaran diproses 100% lokal lewat webhook simulasi SHA-512 ke PostgreSQL tanpa koneksi Midtrans cloud.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
