import path from 'path';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
const isMidtransSandbox = process.env.NEXT_PUBLIC_MIDTRANS_ENV !== 'production';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: path.resolve(__dirname),
  },
  experimental: {
    useOffline: true,
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 768, 1024, 1280, 1600],
    imageSizes: [64, 128, 256, 384],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
  async headers() {
    // Allow Midtrans sandbox origins whenever NEXT_PUBLIC_MIDTRANS_ENV !== 'production'
    const midtransSandboxAssets = isMidtransSandbox
      ? 'https://snap-assets.sandbox.midtrans.com'
      : '';
    const midtransSandboxScripts = isMidtransSandbox
      ? 'https://app.sandbox.midtrans.com https://snap-assets.sandbox.midtrans.com'
      : '';
    const midtransSandboxConnect = isMidtransSandbox
      ? 'https://app.sandbox.midtrans.com https://api.sandbox.midtrans.com https://snap-assets.sandbox.midtrans.com'
      : '';
    const midtransSandboxFrames = isMidtransSandbox
      ? 'https://app.sandbox.midtrans.com https://snap-assets.sandbox.midtrans.com'
      : '';

    const supabaseImgOrigins = new Set<string>(['https://venfarpomhxvaaimvoqc.supabase.co']);
    const supabaseConnectOrigins = new Set<string>([
      'https://venfarpomhxvaaimvoqc.supabase.co',
      'wss://venfarpomhxvaaimvoqc.supabase.co',
    ]);
    if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
      try {
        const supaUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
        if (supaUrl.protocol === 'https:' || supaUrl.protocol === 'http:') {
          supabaseImgOrigins.add(supaUrl.origin);
          supabaseConnectOrigins.add(supaUrl.origin);
          const wsProtocol = supaUrl.protocol === 'https:' ? 'wss:' : 'ws:';
          supabaseConnectOrigins.add(`${wsProtocol}//${supaUrl.host}`);
        }
      } catch {
        // Ignore malformed NEXT_PUBLIC_SUPABASE_URL
      }
    }
    const supabaseImgSrc = Array.from(supabaseImgOrigins).join(' ');
    const supabaseConnectSrc = Array.from(supabaseConnectOrigins).join(' ');

    const extraConnectOrigins = new Set<string>();
    if (isDev) {
      extraConnectOrigins.add('http://localhost:3001');
    }
    if (process.env.NEXT_PUBLIC_API_URL) {
      try {
        const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL).origin;
        if (apiOrigin !== 'https://dapoerdjawa.onrender.com') {
          extraConnectOrigins.add(apiOrigin);
        }
      } catch {
        // Ignore malformed NEXT_PUBLIC_API_URL
      }
    }
    const extraConnectSrc = Array.from(extraConnectOrigins).join(' ');

    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              `default-src 'self'`,
              `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ''}https://app.midtrans.com https://snap-assets.midtrans.com ${midtransSandboxScripts} https://*.google.com https://static.cloudflareinsights.com`.replace(/\s+/g, ' ').trim(),
              `script-src-elem 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ''}https://app.midtrans.com https://snap-assets.midtrans.com ${midtransSandboxScripts} https://*.google.com https://static.cloudflareinsights.com`.replace(/\s+/g, ' ').trim(),
              `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://snap-assets.midtrans.com ${midtransSandboxAssets}`.replace(/\s+/g, ' ').trim(),
              `font-src 'self' https://fonts.gstatic.com https://snap-assets.midtrans.com ${midtransSandboxAssets}`.replace(/\s+/g, ' ').trim(),
              `img-src 'self' data: blob: ${supabaseImgSrc} https://lh3.googleusercontent.com https://snap-assets.midtrans.com ${midtransSandboxAssets}`.replace(/\s+/g, ' ').trim(),
              `connect-src 'self' ${supabaseConnectSrc} https://dapoerdjawa.onrender.com ${extraConnectSrc} https://app.midtrans.com https://api.midtrans.com ${midtransSandboxConnect} https://*.google.com https://static.cloudflareinsights.com https://cloudflareinsights.com`.replace(/\s+/g, ' ').trim(),
              `frame-src 'self' https://app.midtrans.com ${midtransSandboxFrames}`.replace(/\s+/g, ' ').trim(),
              `object-src 'none'`,
              `base-uri 'self'`,
              `form-action 'self'`,
              `frame-ancestors 'none'`,
            ].join('; '),
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(self)',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
