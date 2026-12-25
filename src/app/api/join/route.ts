import { NextRequest, NextResponse } from 'next/server';
import { getAuthSecret, signSession } from '@/lib/auth';
import { acceptInvite } from '@/lib/invites';
import { normalizeUsername } from '@/lib/users';

/**
 * Spend an invitation and sign the new account straight in.
 *
 * This route sits outside the session check — see proxy.ts — because it is by
 * definition called by someone who has no account yet. The token is the whole
 * of the authorisation.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const token = typeof body.token === 'string' ? body.token : '';
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!token) {
      return NextResponse.json({ error: 'This invitation is not valid.' }, { status: 400 });
    }
    if (!normalizeUsername(username)) {
      return NextResponse.json({ error: 'Choose a username.' }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: 'Use a password of at least 8 characters.' }, { status: 400 });
    }

    const secret = getAuthSecret();
    if (!secret) {
      return NextResponse.json({ error: 'Auth not configured' }, { status: 500 });
    }

    let user;
    try {
      user = acceptInvite(token, username, password);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not accept this invitation.';
      // A duplicate username is the unique index talking, not a bad invitation.
      const taken = /UNIQUE|constraint/i.test(message);
      return NextResponse.json(
        { error: taken ? 'That username is taken. Pick another.' : message },
        { status: taken ? 409 : 400 }
      );
    }

    const sessionToken = await signSession(secret, { id: user.id, role: user.role });

    const response = NextResponse.json({
      success: true,
      user: { username: user.username, display_name: user.display_name, role: user.role },
    });
    response.cookies.set('session_token', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    });
    return response;
  } catch (error) {
    console.error('Join error:', error);
    return NextResponse.json({ error: 'Could not create the account.' }, { status: 500 });
  }
}
