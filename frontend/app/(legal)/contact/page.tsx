import type { Metadata } from 'next';

import { STORE_DOMAIN, STORE_NAME } from '@/lib/store-defaults';
import Contact from './components/Contact';

const pageTitle = 'Hubungi Kami';
const pageDescription = `Ada pertanyaan atau kendala? Hubungi tim ${STORE_NAME} melalui WhatsApp, Instagram, atau TikTok. Kami siap membantu Anda.`;

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/contact' },
  openGraph: {
    title: `${pageTitle} | ${STORE_NAME}`,
    description: pageDescription,
    url: `${STORE_DOMAIN}/contact`,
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

export default function ContactPage() {
  return <Contact />;
}
