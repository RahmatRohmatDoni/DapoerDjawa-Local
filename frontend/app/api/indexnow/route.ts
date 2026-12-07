import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { STORE_DOMAIN } from '@/lib/store-defaults';

export const runtime = 'nodejs';

function isValidSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function isAllowedStoreUrl(value: unknown, expectedOrigin: string): value is string {
  if (typeof value !== 'string' || !value.startsWith(STORE_DOMAIN)) return false;
  try {
    return new URL(value).origin === expectedOrigin;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const storeUrl = new URL(STORE_DOMAIN);
  if (
    process.env.ENABLE_INDEXNOW !== 'true' ||
    storeUrl.hostname === 'localhost' ||
    storeUrl.hostname === '127.0.0.1'
  ) {
    return NextResponse.json({ ok: true, skipped: true, reason: 'local-mode' });
  }

  const secret = process.env.INDEXNOW_SECRET;
  const provided = req.headers.get('x-indexnow-secret');
  if (!isValidSecret(provided, secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const rawUrls: unknown[] = Array.isArray(body?.urls) ? body.urls : [];
  if (!rawUrls.length) return NextResponse.json({ ok: false, reason: 'no urls' }, { status: 400 });

  if (!rawUrls.every((u) => isAllowedStoreUrl(u, storeUrl.origin))) {
    return NextResponse.json({ ok: false, reason: 'invalid urls' }, { status: 400 });
  }
  const urls = rawUrls as string[];

  const host = storeUrl.host;
  const key = process.env.INDEXNOW_KEY;
  if (!key) return NextResponse.json({ ok: false, reason: 'no key' }, { status: 500 });

  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host,
        key,
        keyLocation: `${STORE_DOMAIN}/${key}.txt`,
        urlList: urls.slice(0, 10000),
      }),
      signal: AbortSignal.timeout(10000),
    });

    return NextResponse.json({ ok: res.ok, status: res.status });
  } catch {
    return NextResponse.json({ ok: false, reason: 'upstream error' }, { status: 502 });
  }
}
