import type { Metadata } from 'next';

import { STORE_NAME } from '@/lib/store-defaults';

export const metadata: Metadata = {
  title: 'Undangan Admin',
  description: `Aktivasi akun administrator ${STORE_NAME}.`,
  robots: { index: false, follow: false },
};

export default function InviteLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
