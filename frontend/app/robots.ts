import { MetadataRoute } from 'next';
import { STORE_DOMAIN } from '@/lib/store-defaults';

const AI_RETRIEVAL_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
  'DuckAssistBot',
];

const SEARCH_BOTS = ['Googlebot', 'Bingbot', 'Applebot', 'Googlebot-Image'];

const DISALLOW_PATHS = [
  '/dashboard/',
  '/profile/',
  '/checkout/',
  '/cart/',
  '/orders/',
  '/order-success',
  '/offline',
  '/login',
  '/register',
  '/forgot-password',
  '/update-password',
  '/invite',
  '/auth/',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: DISALLOW_PATHS,
      },
      {
        userAgent: SEARCH_BOTS,
        allow: '/',
        disallow: DISALLOW_PATHS,
      },
      {
        userAgent: AI_RETRIEVAL_BOTS,
        allow: '/',
        disallow: DISALLOW_PATHS,
      },
    ],
    sitemap: `${STORE_DOMAIN}/sitemap.xml`,
    host: STORE_DOMAIN,
  };
}
