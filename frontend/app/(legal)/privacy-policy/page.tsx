import type { Metadata } from 'next';

import { STORE_DOMAIN, STORE_NAME } from '@/lib/store-defaults';
import PrivacyPolicy from './components/PrivacyPolicy';

const pageTitle = 'Kebijakan Privasi';
const pageDescription = `Kebijakan privasi dan perlindungan data pengguna di ${STORE_NAME}.`;

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/privacy-policy' },
  openGraph: {
    title: `${pageTitle} | ${STORE_NAME}`,
    description: pageDescription,
    url: `${STORE_DOMAIN}/privacy-policy`,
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

export default function PrivacyPolicyPage() {
  return <PrivacyPolicy />;
}
