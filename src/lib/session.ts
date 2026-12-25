/**
 * Who is asking, on the server side.
 *
 * This is the Node-runtime companion to `auth.ts`: it reads the same signed
 * cookie but may also touch the database, so it resolves a session all the way
 * to a User row. Route handlers and server components import this one. The
 * proxy must NOT — it runs on the edge and cannot open SQLite.
 */
import { cookies } from 'next/headers';
import { getAuthSecret, readSession, type Role, type SessionClaim, type SessionUser } from '@/lib/auth';
import { getOwner, getUserById, sessionsValidFrom, type User } from '@/lib/users';

export type { Role, SessionUser };

/**
 * A local dev server has no login (see the DEV_OPEN note in proxy.ts), so there
 * is no cookie to read and every page would otherwise believe it is being
 * visited by nobody. In development only, fall back to the owner account.
 *
 * Gated on NODE_ENV exactly as the proxy is, and for the same reason: `next
 * build` produces a production bundle, so there is no switch here that could be
 * left on by accident in the deployed site.
 */
const DEV_OPEN = process.env.NODE_ENV === 'development';

/** The signed cookie's claim, before the database is consulted. */
export async function getSessionClaim(): Promise<SessionClaim | null> {
  const token = (await cookies()).get('session_token')?.value;
  return readSession(getAuthSecret(), token);
}

/**
 * The account behind the cookie.
 *
 * The row is re-read rather than trusted from the token, so an account that has
 * been deleted stops resolving here even though its cookie still parses at the
 * edge. The edge gate is coarse; this is the one that decides what data moves.
 */
export async function getSessionUser(): Promise<User | null> {
  const claim = await getSessionClaim();
  if (claim) {
    const user = getUserById(claim.id);
    // A token minted before the account's last password change is spent. This
    // is the check the edge cannot make, and it is why changing a password
    // actually signs the other places out rather than only changing what the
    // next sign-in asks for.
    if (user && !tokenPredatesPasswordChange(claim)) return user;
  }
  if (DEV_OPEN) return getOwner();
  return null;
}

/**
 * True when this token was minted before the account's password last changed.
 *
 * Compared exactly, with no window of grace. A window would be a hole: a
 * session minted inside it survives a password change, and the whole point of
 * changing a password in a hurry is that the other sessions stop. An earlier
 * draft allowed a second of slack and a test caught it letting a token
 * through, because two things that happen in the same breath are less than a
 * second apart.
 *
 * Nothing is needed to protect the session doing the changing: the cutoff is
 * stored before its replacement cookie is minted, so that token is always at
 * or after the cutoff and never trips this.
 */
function tokenPredatesPasswordChange(claim: SessionClaim): boolean {
  const validFrom = sessionsValidFrom(claim.id);
  if (!validFrom) return false;
  const cutoff = Date.parse(validFrom);
  if (!Number.isFinite(cutoff)) return false;
  return claim.issuedAt < cutoff;
}

/** For routes that must have somebody behind them. Throws, caught as a 401. */
export class Unauthorized extends Error {
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'Unauthorized';
  }
}

export async function requireUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) throw new Unauthorized();
  return user;
}

export async function requireOwner(): Promise<User> {
  const user = await requireUser();
  if (user.role !== 'owner') throw new Unauthorized('This is the library keeper\u2019s to change');
  return user;
}

/** The id to attribute a new row to, or null when there is genuinely nobody. */
export async function currentUserId(): Promise<string | null> {
  return (await getSessionUser())?.id ?? null;
}
