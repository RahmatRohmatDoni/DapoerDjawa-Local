import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const rawNext = requestUrl.searchParams.get('next');
  const isSafeRelativePath = (value: string) =>
    value.startsWith('/') && !value.startsWith('//') && !value.includes('\\');
  const next =
    rawNext === null
      ? '/update-password'
      : isSafeRelativePath(rawNext)
        ? rawNext
        : '/';

  if (code) {
    const redirectUrl = new URL(next, requestUrl.origin);
    const safeRedirectUrl =
      redirectUrl.origin === requestUrl.origin
        ? redirectUrl
        : new URL('/', requestUrl.origin);
    const response = NextResponse.redirect(safeRedirectUrl);

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      },
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return response;
    }

    console.error('[auth/callback] Exchange failed:', {
      error: error.message,
      code: code.substring(0, 20) + '...',
      status: error.status,
    });
  }

  // Redirect to error page if code exchange fails or no code present
  return NextResponse.redirect(new URL('/forgot-password?error=auth_failed', requestUrl.origin));
}
