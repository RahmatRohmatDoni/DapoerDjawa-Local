import type { Metadata } from 'next';

import DashboardClient from '@/app/dashboard/components/DashboardClient';
import { STORE_NAME } from '@/lib/store-defaults';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: `Panel manajemen produk dan pesanan ${STORE_NAME}.`,
  robots: { index: false, follow: false },
  alternates: { canonical: '/dashboard' },
};

export default function DashboardPage() {
  return (
    <main className="w-full bg-gray-50 min-h-screen">
      <DashboardClient />
    </main>
  );
}
