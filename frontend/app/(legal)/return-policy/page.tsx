import type { Metadata } from 'next';

import { STORE_DOMAIN, STORE_NAME } from '@/lib/store-defaults';
import ReturnPolicy from './components/ReturnPolicy';

const pageTitle = 'Kebijakan Pengembalian';
const pageDescription = `Syarat dan prosedur pengembalian barang atau dana di ${STORE_NAME}.`;

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/return-policy' },
  openGraph: {
    title: `${pageTitle} | ${STORE_NAME}`,
    description: pageDescription,
    url: `${STORE_DOMAIN}/return-policy`,
    siteName: STORE_NAME,
    type: 'website',
    locale: 'id_ID',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${pageTitle} | ${STORE_NAME}`,
    description: pageDescription,
  },
};

export default function ReturnPolicyPage() {
  return <ReturnPolicy />;
}
