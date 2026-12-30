import { jwtVerify } from 'jose';
import { NextResponse, type NextRequest } from 'next/server';

const AUTH_REQUIRED = ['/dashboard', '/checkout', '/orders', '/profile', '/order-success'];
const ADMIN_REQUIRED = ['/dashboard'];
const ACCESS_COOKIE = 'dd_access_token';
const REFRESH_COOKIE = 'dd_refresh_token';

interface TokenClaims {
  sub?: string;
  email?: string;
  role?: string;
}

async function verifyAccessJwt(token: string): Promise<TokenClaims | null> {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256'],
    });
    if (typeof payload.sub !== 'string') return null;
    return {
      sub: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      role: typeof payload.role === 'string' ? payload.role.trim().toLowerCase() : 'user',
    };
  } catch {
    return null;
  }
}

function extractSetCookies(headers: Headers): string[] {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof getSetCookie === 'function') {
    return getSetCookie.call(headers);
  }
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

function buildMergedCookieHeader(request: NextRequest, setCookies: string[]): string {
  const cookieMap = new Map<string, string>();
  for (const cookie of request.cookies.getAll()) {
    cookieMap.set(cookie.name, cookie.value);
  }
  for (const raw of setCookies) {
    const firstSegment = raw.split(';', 1)[0]?.trim();
    if (!firstSegment) continue;
    const eqIdx = firstSegment.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstSegment.slice(0, eqIdx).trim();
    const value = firstSegment.slice(eqIdx + 1).trim();
    if (name === ACCESS_COOKIE || name === REFRESH_COOKIE) {
      if (value) {
        cookieMap.set(name, value);
      } else {
        cookieMap.delete(name);
      }
    }
  }
  return Array.from(cookieMap.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

type RefreshOutcome = {
  claims: TokenClaims | null;
  setCookies: string[];
};

// Single-flight: beberapa request paralel (dokumen + RSC/prefetch) bisa tiba bersamaan
// dengan refresh token yang sama. Backend merotasi token secara atomik, jadi hanya
// satu panggilan yang boleh jalan; sisanya menunggu hasil yang sama supaya tidak
// memicu 401 + cookie penghapus yang me-logout user.
const refreshInFlight = new Map<string, Promise<RefreshOutcome>>();

async function refreshViaBackend(refreshToken: string, backendUrl: string): Promise<RefreshOutcome> {
  const existing = refreshInFlight.get(refreshToken);
  if (existing) return existing;

  const task = (async (): Promise<RefreshOutcome> => {
    try {
      const refreshRes = await fetch(`${backendUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          cookie: `${REFRESH_COOKIE}=${refreshToken}`,
        },
        signal: AbortSignal.timeout(5000),
      });
      if (refreshRes.ok) {
        const body = (await refreshRes.json().catch(() => null)) as {
          user?: { id?: string; email?: string; role?: string };
        } | null;
        if (body?.user?.id) {
          return {
            claims: {
              sub: body.user.id,
              email: body.user.email,
              role: (body.user.role || 'user').toLowerCase(),
            },
            setCookies: extractSetCookies(refreshRes.headers),
          };
        }
        return { claims: null, setCookies: [] };
      }
      if (refreshRes.status === 401 || refreshRes.status === 403) {
        return { claims: null, setCookies: extractSetCookies(refreshRes.headers) };
      }
      return { claims: null, setCookies: [] };
    } catch {
      // Backend unreachable -> fail closed di pemanggil
      return { claims: null, setCookies: [] };
    }
  })();

  refreshInFlight.set(refreshToken, task);
  const cleanup = () => {
    refreshInFlight.delete(refreshToken);
  };
  task.then(cleanup, cleanup);
  return task;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const needsAuth = AUTH_REQUIRED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!needsAuth) {
    return NextResponse.next();
  }

  const needsAdmin = ADMIN_REQUIRED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

  let claims = accessToken ? await verifyAccessJwt(accessToken) : null;
  const refreshedSetCookies: string[] = [];
  const clearingSetCookies: string[] = [];

  // Attempt transparent refresh via local backend when access token expired but refresh token exists
  if (!claims && refreshToken) {
    const backendUrl = (process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
    const outcome = await refreshViaBackend(refreshToken, backendUrl);
    if (outcome.claims) {
      claims = outcome.claims;
      refreshedSetCookies.push(...outcome.setCookies);
    } else if (outcome.setCookies.length > 0) {
      clearingSetCookies.push(...outcome.setCookies);
    }
  }

  if (!claims?.sub) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', `${pathname}${request.nextUrl.search}`);
    const loginRes = NextResponse.redirect(loginUrl);
    for (const c of clearingSetCookies) {
      loginRes.headers.append('set-cookie', c);
    }
    return loginRes;
  }

  if (needsAdmin && claims.role !== 'admin' && claims.role !== 'owner') {
    const homeRes = NextResponse.redirect(new URL('/', request.url));
    for (const c of refreshedSetCookies) homeRes.headers.append('set-cookie', c);
    return homeRes;
  }

  let response: NextResponse;
  if (refreshedSetCookies.length > 0) {
    const requestHeaders = new Headers(request.headers);
    const mergedCookieHeader = buildMergedCookieHeader(request, refreshedSetCookies);
    if (mergedCookieHeader) {
      requestHeaders.set('cookie', mergedCookieHeader);
    } else {
      requestHeaders.delete('cookie');
    }
    response = NextResponse.next({ request: { headers: requestHeaders } });
    for (const c of refreshedSetCookies) {
      response.headers.append('set-cookie', c);
    }
  } else {
    response = NextResponse.next();
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|api/|uploads/|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|llms.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2)$).*)',
  ],
};
