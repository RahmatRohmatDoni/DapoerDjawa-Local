import type { Metadata } from 'next';

import { STORE_DOMAIN, STORE_NAME } from '@/lib/store-defaults';
import TermsConditions from './components/TermsConditions';

const pageTitle = 'Syarat & Ketentuan';
const pageDescription = `Syarat dan ketentuan penggunaan layanan di ${STORE_NAME}.`;

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/terms-conditions' },
  openGraph: {
    title: `${pageTitle} | ${STORE_NAME}`,
    description: pageDescription,
    url: `${STORE_DOMAIN}/terms-conditions`,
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

export default function TermsConditionsPage() {
  return <TermsConditions />;
}
