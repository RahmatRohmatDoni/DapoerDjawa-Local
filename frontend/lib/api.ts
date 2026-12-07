export const API_URL = (process.env.NEXT_PUBLIC_API_URL || '/api/backend').replace(/\/+$/, '');

export const SERVER_API_URL = (
  process.env.BACKEND_INTERNAL_URL || 'http://127.0.0.1:3001'
).replace(/\/+$/, '');

/**
 * Fetch wrapper with request timeout that composes cleanly with an optional external AbortSignal.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15000,
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, timeoutMs);

  try {
    return await fetch(input, {
      credentials: 'include',
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

let refreshPromise: Promise<boolean> | null = null;

export async function attemptSessionRefresh(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!refreshPromise) {
    refreshPromise = fetchWithTimeout(
      `${API_URL}/auth/refresh`,
      {
        method: 'POST',
        credentials: 'include',
      },
      10000,
    )
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/verify-otp', '/auth/refresh'];

/**
 * Same-origin authenticated API fetch with HttpOnly cookies and automatic single-flight token refresh on 401.
 */
export async function apiFetch(
  path: string,
  init: RequestInit = {},
  timeoutMs = 15000,
): Promise<Response> {
  const normalizedPath = path.startsWith('http')
    ? path
    : `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;

  const res = await fetchWithTimeout(normalizedPath, { credentials: 'include', ...init }, timeoutMs);

  if (
    res.status === 401 &&
    typeof window !== 'undefined' &&
    !SKIP_REFRESH_PATHS.some((p) => normalizedPath.includes(p))
  ) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed) {
      return fetchWithTimeout(normalizedPath, { credentials: 'include', ...init }, timeoutMs);
    }
    window.dispatchEvent(new Event('dd-auth-expired'));
  }

  return res;
}

/** Parse a Response body as JSON without throwing on non-JSON / empty error responses. */
export async function safeJson<T = Record<string, unknown>>(
  res: Response,
  fallback: T = {} as T,
): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}
