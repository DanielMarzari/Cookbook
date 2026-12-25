/**
 * Invitations.
 *
 * There is no sign-up page. The only way a second account exists is that the
 * owner made a link for one named person and sent it to them, which is the
 * whole security model: the door has no handle on the outside.
 *
 * The link is delivered by the owner however they like — text, email, read down
 * the phone. Nothing here sends mail, because a mail service is a running cost
 * and a set of credentials for something a copied link already does.
 */
import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import { createUser, type Role, type User } from '@/lib/users';

export interface Invite {
  token: string;
  label: string | null;
  role: Role;
  created_by: string | null;
  created_at: string | null;
  expires_at: string | null;
  accepted_at: string | null;
  accepted_by: string | null;
}

/** How long an unaccepted invitation stays good. */
const INVITE_TTL_DAYS = 14;

/**
 * Pure entropy, no readable stem.
 *
 * A share link gets a title in it because guessing one buys you a recipe. This
 * buys an account, so there is nothing in it to guess at or to shoulder-read.
 */
function makeInviteToken(): string {
  return `${randomUUID()}${randomUUID()}`.replace(/-/g, '');
}

export function createInvite(opts: { label?: string | null; role?: Role; createdBy?: string | null } = {}): Invite {
  const now = new Date();
  const expires = new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

  const invite: Invite = {
    token: makeInviteToken(),
    label: (opts.label || '').trim() || null,
    role: opts.role || 'member',
    created_by: opts.createdBy ?? null,
    created_at: now.toISOString(),
    expires_at: expires.toISOString(),
    accepted_at: null,
    accepted_by: null,
  };

  getDb()
    .prepare(
      `INSERT INTO invites (token, label, role, created_by, created_at, expires_at, accepted_at, accepted_by)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`
    )
    .run(
      invite.token,
      invite.label,
      invite.role,
      invite.created_by,
      invite.created_at,
      invite.expires_at
    );

  return invite;
}

export function getInvite(token: string): Invite | null {
  if (!token) return null;
  const row = getDb().prepare('SELECT * FROM invites WHERE token = ?').get(token) as Invite | undefined;
  return row ?? null;
}

export type InviteState = 'open' | 'accepted' | 'expired' | 'missing';

export function inviteState(invite: Invite | null): InviteState {
  if (!invite) return 'missing';
  if (invite.accepted_at) return 'accepted';
  if (invite.expires_at && Date.parse(invite.expires_at) < Date.now()) return 'expired';
  return 'open';
}

export function listInvites(): Invite[] {
  return getDb().prepare('SELECT * FROM invites ORDER BY created_at DESC').all() as Invite[];
}

export function revokeInvite(token: string): void {
  // An unaccepted invitation is deleted outright rather than flagged: there is
  // nothing to keep a record of, and a row that lingers is a row that might
  // one day be read as open.
  getDb().prepare('DELETE FROM invites WHERE token = ? AND accepted_at IS NULL').run(token);
}

/**
 * Spend an invitation and make the account in one transaction.
 *
 * Both halves or neither: an invitation marked used with no account behind it
 * would strand the person it was sent to, and an account made from an
 * invitation still marked open would let the next holder of the link make
 * another one.
 */
export function acceptInvite(token: string, username: string, password: string): User {
  const db = getDb();

  const accept = db.transaction((): User => {
    const invite = getInvite(token);
    const state = inviteState(invite);
    if (!invite || state !== 'open') {
      throw new Error(
        state === 'accepted'
          ? 'This invitation has already been used.'
          : state === 'expired'
            ? 'This invitation has expired. Ask for a fresh link.'
            : 'This invitation is not valid.'
      );
    }

    const user = createUser({ username, password, role: invite.role });

    db.prepare('UPDATE invites SET accepted_at = ?, accepted_by = ? WHERE token = ?').run(
      new Date().toISOString(),
      user.id,
      token
    );

    return user;
  });

  return accept();
}
