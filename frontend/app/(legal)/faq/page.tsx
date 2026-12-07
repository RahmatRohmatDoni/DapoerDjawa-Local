import type { Metadata } from 'next';

import { STORE_DOMAIN, STORE_NAME } from '@/lib/store-defaults';
import { escapeJsonLd } from '@/lib/sanitize';
import { getFaqSchemaQuestions } from '@/lib/questions';
import FAQ from './components/FAQ';

const pageTitle = 'FAQ - Pertanyaan Umum';
const pageDescription = `Temukan jawaban atas pertanyaan yang sering diajukan seputar produk, pemesanan, pengiriman, dan pembayaran di ${STORE_NAME}.`;

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/faq' },
  openGraph: {
    title: `${pageTitle} | ${STORE_NAME}`,
    description: pageDescription,
    url: `${STORE_DOMAIN}/faq`,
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

export default function FAQPage() {
  const faqQuestions = getFaqSchemaQuestions();

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqQuestions.map((q) => ({
      '@type': 'Question',
      name: q.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: q.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(faqJsonLd) }}
      />
      <FAQ />
    </>
  );
}
