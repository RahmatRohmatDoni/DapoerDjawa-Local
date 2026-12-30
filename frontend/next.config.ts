import path from 'path';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
const backendInternalUrl = (
  process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3001'
).replace(/\/+$/, '');
const enableHsts = process.env.ENABLE_HSTS === 'true';
const useMidtransLive = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER === 'midtrans';
const enableCfAnalytics =
  process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === 'true' &&
  Boolean(process.env.NEXT_PUBLIC_CF_BEACON_TOKEN);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    unoptimized: true,
    dangerouslyAllowLocalIP: true,
    remotePatterns: [
      { protocol: 'http', hostname: 'localhost', port: '3001' },
      { protocol: 'http', hostname: '127.0.0.1', port: '3001' },
    ],
  },
  async rewrites() {
    return [
      {
        source: '/api/backend/:path*',
        destination: `${backendInternalUrl}/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${backendInternalUrl}/uploads/:path*`,
      },
    ];
  },
  async headers() {
    const midtransScripts = useMidtransLive
      ? 'https://app.midtrans.com https://app.sandbox.midtrans.com https://snap-assets.midtrans.com https://snap-assets.sandbox.midtrans.com'
      : '';
    const midtransConnect = useMidtransLive
      ? 'https://app.midtrans.com https://api.midtrans.com https://app.sandbox.midtrans.com https://api.sandbox.midtrans.com'
      : '';
    const midtransFrames = useMidtransLive
      ? 'https://app.midtrans.com https://app.sandbox.midtrans.com'
      : '';
    const cfAnalyticsScript = enableCfAnalytics ? 'https://static.cloudflareinsights.com' : '';
    const cfAnalyticsConnect = enableCfAnalytics ? 'https://cloudflareinsights.com' : '';

    const headers = [
      {
        key: 'Content-Security-Policy',
        value: [
          `default-src 'self'`,
          `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval'" : ''} ${midtransScripts} ${cfAnalyticsScript}`
            .replace(/\s+/g, ' ')
            .trim(),
          `script-src-elem 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval'" : ''} ${midtransScripts} ${cfAnalyticsScript}`
            .replace(/\s+/g, ' ')
            .trim(),
          `style-src 'self' 'unsafe-inline'`.trim(),
          `font-src 'self' data:`.trim(),
          `img-src 'self' data: blob: http://localhost:3001 http://127.0.0.1:3001`.trim(),
          `connect-src 'self' http://localhost:3001 http://127.0.0.1:3001 ${midtransConnect} ${cfAnalyticsConnect}`
            .replace(/\s+/g, ' ')
            .trim(),
          `frame-src 'self' ${midtransFrames}`.replace(/\s+/g, ' ').trim(),
          `object-src 'none'`,
          `base-uri 'self'`,
          `form-action 'self'`,
          `frame-ancestors 'none'`,
        ].join('; '),
      },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), payment=(self)',
      },
    ];

    if (enableHsts) {
      headers.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
      });
    }

    return [{ source: '/(.*)', headers }];
  },
};

export default nextConfig;
