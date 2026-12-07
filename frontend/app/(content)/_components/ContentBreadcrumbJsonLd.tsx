import { STORE_DOMAIN } from '@/lib/store-defaults';
import { escapeJsonLd } from '@/lib/sanitize';

interface ContentBreadcrumbJsonLdProps {
  name: string;
  path: string;
}

export function ContentBreadcrumbJsonLd({ name, path }: ContentBreadcrumbJsonLdProps) {
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Beranda',
        item: STORE_DOMAIN,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name,
        item: `${STORE_DOMAIN}${path}`,
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: escapeJsonLd(breadcrumbJsonLd) }}
    />
  );
}
