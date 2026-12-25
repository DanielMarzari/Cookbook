import { NextRequest, NextResponse } from 'next/server';
import { getAuthSecret, signSession } from '@/lib/auth';
import { getSessionUser } from '@/lib/session';
import { authenticate, countUsers, createUser, type User } from '@/lib/users';

const COOKIE = 'session_token';
const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

function setSessionCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: THIRTY_DAYS_SECONDS,
    path: '/',
  });
  return response;
}

/**
 * The one-time door.
 *
 * If there are no accounts at all, the site has nobody who could possibly sign
 * in, and nobody who could be asked to make the first account either. So while
 * the users table is empty — and only while it is empty — the old shared
 * AUTH_PASSWORD still opens the site, and doing so mints the owner account.
 *
 * This is a lockout guard, not a login path. It is the same secret that
 * protected the whole site before accounts existed, so it grants nothing that
 * was not already granted, and it stops working the instant one account exists.
 */
function bootstrapOwner(username: string, password: string): User | null {
  if (countUsers() > 0) return null;

  const sitePassword = process.env.AUTH_PASSWORD;
  if (!sitePassword || password !== sitePassword) return null;

  return createUser({ username, password, role: 'owner' });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json({ error: 'Enter a username and password' }, { status: 400 });
    }

    const secret = getAuthSecret();
    if (!secret) {
      return NextResponse.json({ error: 'Auth not configured' }, { status: 500 });
    }

    const user = authenticate(username, password) ?? bootstrapOwner(username, password);

    if (!user) {
      // Deliberately one message for both halves: naming which was wrong tells
      // a stranger which usernames exist.
      return NextResponse.json({ error: 'That username and password do not match' }, { status: 401 });
    }

    const token = await signSession(secret, { id: user.id, role: user.role });
    return setSessionCookie(
      NextResponse.json({ success: true, user: { username: user.username, display_name: user.display_name, role: user.role } }),
      token
    );
  } catch (error) {
    console.error('Auth error:', error);
    return NextResponse.json({ error: 'Auth failed' }, { status: 500 });
  }
}

/** Who am I — used by the client to label the account menu. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }
    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Auth check error:', error);
    return NextResponse.json({ authenticated: false }, { status: 500 });
  }
}

/** Sign out: clear the cookie. Nothing server-side to forget — it is stateless. */
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });
  return response;
}
