import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAuthSecret, verifySession } from '@/lib/auth';

/**
 * Skip the password on a local dev server.
 *
 * Deliberately gated on NODE_ENV rather than an env flag, so there is no switch
 * that could be left on in production by accident. `next build` produces a
 * production bundle, which is what the server runs, so the deployed site always
 * asks for the password no matter what is set in the environment.
 */
const DEV_OPEN = process.env.NODE_ENV === 'development';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (DEV_OPEN) {
    return NextResponse.next();
  }

  // Allow login page and auth API
  if (pathname.startsWith('/login') || pathname.startsWith('/api/auth')) {
    return NextResponse.next();
  }

  // The invitation is public on purpose — it is sent to people who do not have
  // the site password and never will. Only these two prefixes open: /e/<slug>
  // is the guest page, and /api/events/public/* is the narrow API behind it,
  // which can read one event by slug and write that guest's own reply. Nothing
  // under /events (the host's side) is covered by this.
  if (pathname.startsWith('/e/') || pathname.startsWith('/api/events/public/')) {
    return NextResponse.next();
  }

  // A shared recipe is the same bargain: /r/<token> is readable by whoever holds
  // the link and nothing else. It is a page only — there is no public recipe API
  // to go with it, because nothing a guest does needs to write.
  if (pathname.startsWith('/r/')) {
    return NextResponse.next();
  }

  // Allow other static assets
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.jpg') ||
    pathname.endsWith('.jpeg') ||
    pathname.endsWith('.gif') ||
    pathname.endsWith('.svg') ||
    pathname.endsWith('.webp')
  ) {
    return NextResponse.next();
  }

  // Verify the session cookie's signature — presence alone is not enough.
  const sessionToken = request.cookies.get('session_token')?.value;
  const valid = await verifySession(getAuthSecret(), sessionToken);

  if (!valid) {
    // API callers get a clean 401; page navigations get redirected to login.
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
