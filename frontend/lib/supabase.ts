import { createBrowserClient } from '@supabase/ssr';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables.');
}

export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey, {
  cookies: {
    getAll() {
      if (typeof document === 'undefined' || !document.cookie) return [];
      return document.cookie
        .split('; ')
        .filter(Boolean)
        .map((cookie) => {
          const eqIdx = cookie.indexOf('=');
          if (eqIdx === -1) return { name: cookie, value: '' };
          const name = cookie.slice(0, eqIdx);
          const rawValue = cookie.slice(eqIdx + 1);
          try {
            return { name, value: decodeURIComponent(rawValue) };
          } catch {
            return { name, value: rawValue };
          }
        });
    },
    setAll(cookiesToSet) {
      if (typeof document === 'undefined') return;
      cookiesToSet.forEach(({ name, value, options }) => {
        const parts: string[] = [`${name}=${encodeURIComponent(value)}`];
        if (options?.maxAge !== undefined) {
          parts.push(`max-age=${options.maxAge}`);
          const expires =
            options.maxAge <= 0
              ? 'Thu, 01 Jan 1970 00:00:00 GMT'
              : new Date(Date.now() + options.maxAge * 1000).toUTCString();
          parts.push(`expires=${expires}`);
        } else if (options?.expires) {
          const expires =
            options.expires instanceof Date
              ? options.expires.toUTCString()
              : options.expires;
          parts.push(`expires=${expires}`);
        }
        parts.push(`path=${options?.path ?? '/'}`);
        if (options?.domain) parts.push(`domain=${options.domain}`);
        parts.push(`SameSite=${options?.sameSite ?? 'Lax'}`);
        if (options?.secure) parts.push('Secure');
        document.cookie = parts.join('; ');
      });
    },
  },
});
