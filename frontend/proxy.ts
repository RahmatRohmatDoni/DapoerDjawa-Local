import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const AUTH_REQUIRED = ['/dashboard', '/checkout', '/orders', '/profile', '/order-success'];
const ADMIN_REQUIRED = ['/dashboard'];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { pathname } = request.nextUrl;
  const needsAuth = AUTH_REQUIRED.some((p) => pathname === p || pathname.startsWith(p + '/'));

  if (needsAuth) {
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Verify user profile exists (prevents Google OAuth users from bypassing /auth/verify OTP)
    // SECURITY: RLS policy on 'users' table MUST prevent users from updating their own 'role' column.
    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('role')
      .eq('id_user', user.id)
      .maybeSingle();

    // Admin/owner check for dashboard
    const needsAdmin = ADMIN_REQUIRED.some((p) => pathname === p || pathname.startsWith(p + '/'));
    if (needsAdmin) {
      const role = profile?.role?.toLowerCase();
      if (profileError || (role !== 'admin' && role !== 'owner')) {
        return NextResponse.redirect(new URL('/', request.url));
      }
    } else if (!profileError && !profile) {
      return NextResponse.redirect(new URL('/auth/verify', request.url));
    }
  } else {
    // Refresh session for non-protected routes
    await supabase.auth.getUser();
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
