import { NextResponse } from 'next/server';
import { getAuthSecret, signSession } from '@/lib/auth';
import { getSessionUser } from '@/lib/session';
import { ProfileError, changePassword, setDisplayName, setUsername } from '@/lib/users';

const COOKIE = 'session_token';
const THIRTY_DAYS = 60 * 60 * 24 * 30;

/**
 * Your own account: the name on it, the name you sign in with, the password.
 *
 * Open to every account, not just the owner — a member's own details are
 * theirs. Everything here acts on the caller and reads the id from the signed
 * cookie, never from the body, so there is no shape of request that edits
 * somebody else.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({
    user: {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      role: user.role,
      created_at: user.created_at,
    },
  });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 });
  }

  const { display_name, username, current_password, new_password } = body as Record<string, unknown>;

  try {
    let updated = user;
    let reissue = false;

    if (typeof display_name === 'string') {
      updated = setDisplayName(user.id, display_name);
    }

    if (typeof username === 'string' && username.trim()) {
      if (typeof current_password !== 'string') {
        return NextResponse.json(
          { error: 'Your current password is needed to change your username.' },
          { status: 400 }
        );
      }
      updated = setUsername(user.id, username, current_password);
    }

    if (typeof new_password === 'string' && new_password) {
      if (typeof current_password !== 'string') {
        return NextResponse.json(
          { error: 'Your current password is needed to set a new one.' },
          { status: 400 }
        );
      }
      updated = changePassword(user.id, current_password, new_password);
      reissue = true;
    }

    const response = NextResponse.json({
      ok: true,
      signedOutElsewhere: reissue,
      user: {
        id: updated.id,
        username: updated.username,
        display_name: updated.display_name,
        role: updated.role,
      },
    });

    // A password change invalidates every token older than it — including the
    // one in this browser. Hand back a fresh one in the same response so the
    // person who just changed their password is the one person it does not
    // sign out.
    if (reissue) {
      const secret = getAuthSecret();
      if (secret) {
        const token = await signSession(secret, { id: updated.id, role: updated.role });
        response.cookies.set(COOKIE, token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: THIRTY_DAYS,
          path: '/',
        });
      }
    }

    return response;
  } catch (error) {
    if (error instanceof ProfileError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Profile update error:', error);
    return NextResponse.json({ error: 'Could not save that.' }, { status: 500 });
  }
}
