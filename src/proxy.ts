import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAuthSecret, readSession } from '@/lib/auth';

/**
 * Skip the password on a local dev server.
 *
 * Deliberately gated on NODE_ENV rather than an env flag, so there is no switch
 * that could be left on in production by accident. `next build` produces a
 * production bundle, which is what the server runs, so the deployed site always
 * asks for the password no matter what is set in the environment.
 */
const DEV_OPEN = process.env.NODE_ENV === 'development';

/**
 * The parts of the library that belong to its keeper.
 *
 * An invited member gets the five sections a second cook actually uses —
 * recipes, planner, dinners, charcuterie, grocery — each isolated to them. The
 * rest is reference material and workbench: one shared ingredient library that
 * every account's nutrition resolves against, the flavour work, the canon, and
 * the owner's own cookbooks, sources and cleanup list.
 *
 * This is a coarse gate and knows only the role in the cookie. It is not what
 * keeps one account's recipes out of another's — that is `owner_id` and the
 * queries themselves. This just stops a member landing on a page built for
 * somebody else's library.
 */
const OWNER_ONLY = [
  '/flavor',
  '/seasonal',
  '/techniques',
  '/canon',
  '/ingredients',
  '/inspiration',
  '/sources',
  '/books',
  '/todo',
  '/accounts',
  '/api/flavor',
  '/api/techniques',
  '/api/user-technique-skills',
  '/api/books',
  '/api/ideas',
  '/api/todos',
  '/api/farms',
  '/api/invites',
  // Minting and revoking shares is the owner's. Taking a copy of one is not,
  // and lives at /api/accept-share so that this prefix can stay absolute.
  '/api/shares',
  '/api/accounts',
];

/** `/todo` matches `/todo` and `/todo/x`, never `/todolist`. */
function underPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isOwnerOnly(pathname: string, method: string): boolean {
  if (OWNER_ONLY.some((p) => underPrefix(pathname, p))) return true;

  // A member's recipes resolve their nutrition against the same shared
  // ingredient library, and the recipe editor searches it, so reading it has to
  // stay open to everyone. Changing it does not: the library is the owner's.
  if (underPrefix(pathname, '/api/ingredients') && method !== 'GET') return true;

  // Same bargain for the source list. It is shared vocabulary -- the names a
  // recipe is attributed to -- and a copied family recipe keeps its
  // attribution, so everyone has to be able to read it. Only the owner curates
  // it; the /sources page itself stays owner-only above.
  if (underPrefix(pathname, '/api/sources') && method !== 'GET') return true;

  // Cookbooks are open to everyone -- making one and collecting recipes into
  // it is ordinary use, and each account's cookbooks hold only their own
  // recipes. Scanned books are not: importing a PDF is the owner's, and the
  // shelf it fills lives behind /api/books above.
  if (underPrefix(pathname, '/api/recipes/import-pdf')) return true;

  return false;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (DEV_OPEN) {
    return NextResponse.next();
  }

  // Allow login page and auth API
  if (pathname.startsWith('/login') || pathname.startsWith('/api/auth')) {
    return NextResponse.next();
  }

  // Accepting an invitation necessarily happens before there is an account to
  // sign in with, so the join page and the one API behind it sit outside the
  // session check. The token in the URL is the whole of the authorisation, and
  // it is spent the moment it is accepted.
  if (pathname.startsWith('/join/') || pathname.startsWith('/api/join')) {
    return NextResponse.next();
  }

  // The invitation is public on purpose — it is sent to people who do not have
  // an account and never will. Only these two prefixes open: /e/<slug>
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
  const session = await readSession(getAuthSecret(), sessionToken);

  if (!session) {
    // API callers get a clean 401; page navigations get redirected to login.
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Carry where they were going, so a link someone was sent still lands
    // after they sign in instead of dumping them on the home page.
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }

  if (session.role !== 'owner' && isOwnerOnly(pathname, request.method)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Not yours to open' }, { status: 403 });
    }
    // Send them somewhere that is theirs rather than showing a wall.
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
