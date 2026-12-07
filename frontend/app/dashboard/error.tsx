'use client';

import { useEffect } from 'react';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.error('Dashboard error:', error);
    }
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="text-center">
        <h2 className="mb-2 text-xl font-bold text-gray-900">Terjadi Kesalahan</h2>
        <p className="mb-4 text-sm text-gray-600">
          Dashboard gagal dimuat. Silakan coba lagi.
        </p>
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 transition"
        >
          Coba Lagi
        </button>
      </div>
    </div>
  );
}
