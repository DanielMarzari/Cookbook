/**
 * Accounts.
 *
 * The site used to be one shared password: anybody who had it was, as far as
 * the database was concerned, the same person. Named accounts replace it, which
 * is what makes "my recipes" and "hers" meaningful enough to share between.
 *
 * Passwords are hashed with scrypt from node:crypto — deliberately no new
 * dependency. scrypt is memory-hard and built in; for a cookbook with a handful
 * of accounts it is the right amount of ceremony.
 */
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto';
import { getDb } from '@/lib/db';
import { adoptUnownedRows } from '@/lib/ownership';

export type Role = 'owner' | 'member';

export interface User {
  id: string;
  username: string;
  display_name: string | null;
  role: Role;
  created_at: string | null;
}

interface UserRow extends User {
  password_hash: string;
}

const KEY_LENGTH = 64;

/**
 * One spelling of a username.
 *
 * Case and spaces are both thrown away, so "D Marzari", "d marzari" and
 * "dmarzari" are one account and not three -- somebody who thinks of their name
 * as two words should not be locked out for typing it that way. The normalised
 * form is what gets stored and indexed, so uniqueness is enforced by the
 * database rather than by remembering to call this on every path.
 */
export function normalizeUsername(name: string): string {
  return (name || '').toLowerCase().replace(/\s+/g, '');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = (stored || '').split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;

  let expected: Buffer;
  try {
    expected = Buffer.from(hashHex, 'hex');
  } catch {
    return false;
  }
  if (expected.length === 0) return false;

  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A password worth pasting into a password manager and never typing. */
export function generatePassword(): string {
  // Base64url over 18 bytes: 24 characters, ~107 bits, nothing ambiguous to
  // read aloud and nothing a shell or a URL will reinterpret.
  return randomBytes(18).toString('base64url');
}

const SELECT = 'id, username, display_name, role, created_at';

export function getUserByUsername(username: string): UserRow | null {
  const row = getDb()
    .prepare(`SELECT ${SELECT}, password_hash FROM users WHERE username = ?`)
    .get(normalizeUsername(username)) as UserRow | undefined;
  return row ?? null;
}

export function getUserById(id: string): User | null {
  const row = getDb().prepare(`SELECT ${SELECT} FROM users WHERE id = ?`).get(id) as User | undefined;
  return row ?? null;
}

export function listUsers(): User[] {
  return getDb()
    .prepare(`SELECT ${SELECT} FROM users ORDER BY role = 'owner' DESC, created_at`)
    .all() as User[];
}

export function countUsers(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number } | undefined;
  return row?.n ?? 0;
}

/** The keeper of the library. Used to attribute every pre-accounts row. */
export function getOwner(): User | null {
  const row = getDb()
    .prepare(`SELECT ${SELECT} FROM users WHERE role = 'owner' ORDER BY created_at LIMIT 1`)
    .get() as User | undefined;
  return row ?? null;
}

export interface NewUser {
  username: string;
  password: string;
  displayName?: string | null;
  role?: Role;
}

/** Throws on a duplicate username, which the unique index decides, not a check. */
export function createUser({ username, password, displayName, role = 'member' }: NewUser): User {
  const normalized = normalizeUsername(username);
  if (!normalized) throw new Error('A username is required');
  if (!password || password.length < 8) {
    throw new Error('A password of at least 8 characters is required');
  }

  const user: User = {
    id: randomUUID(),
    username: normalized,
    display_name: (displayName || '').trim() || username.trim(),
    role,
    created_at: new Date().toISOString(),
  };

  getDb()
    .prepare(
      `INSERT INTO users (id, username, password_hash, display_name, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(user.id, user.username, hashPassword(password), user.display_name, user.role, user.created_at);

  // The library predates its keeper. A deployed process may well have opened
  // the database before any owner existed, so the sweep that attributes the old
  // rows has to run again the moment there is somebody to attribute them to.
  if (role === 'owner') adoptUnownedRows(getDb(), user.id);

  return user;
}

export function setPassword(userId: string, password: string): void {
  if (!password || password.length < 8) {
    throw new Error('A password of at least 8 characters is required');
  }
  getDb().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), userId);
}

/** Username and password together, or null. Never says which half was wrong. */
export function authenticate(username: string, password: string): User | null {
  const row = getUserByUsername(username);
  if (!row) {
    // Spend the same work on a missing user as on a real one, so the response
    // time does not answer "is there an account by this name?".
    verifyPassword(password, hashPassword('decoy'));
    return null;
  }
  if (!verifyPassword(password, row.password_hash)) return null;
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    role: row.role,
    created_at: row.created_at,
  };
}

/** The owner cannot be removed — there would be nobody to attribute the library to. */
export function deleteUser(userId: string): void {
  getDb().prepare("DELETE FROM users WHERE id = ? AND role != 'owner'").run(userId);
}

/** Thrown when a change is refused for a reason worth showing the person. */
export class ProfileError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = 'ProfileError';
  }
}

/**
 * Change your own display name.
 *
 * Free of a password check: a display name is a label, and getting it wrong
 * costs nothing but a second edit. The username and the password are a
 * different matter, and ask below.
 */
export function setDisplayName(userId: string, displayName: string): User {
  const name = (displayName || '').trim();
  if (!name) throw new ProfileError('A name is needed.');
  if (name.length > 60) throw new ProfileError('That name is too long.');
  getDb().prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, userId);
  const user = getUserById(userId);
  if (!user) throw new ProfileError('No such account.', 404);
  return user;
}

/**
 * Change your own username.
 *
 * Asks for the current password, because the username is how you sign in:
 * someone at a borrowed screen could otherwise change the name its owner
 * types and leave them locked out of an account that still works.
 *
 * Sessions survive it — a token carries the account's id, never its name —
 * so changing this does not sign anybody out.
 */
export function setUsername(userId: string, rawUsername: string, currentPassword: string): User {
  const row = getDb()
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(userId) as { password_hash: string } | undefined;
  if (!row) throw new ProfileError('No such account.', 404);
  if (!verifyPassword(currentPassword, row.password_hash)) {
    throw new ProfileError('That is not your current password.', 403);
  }

  const username = normalizeUsername(rawUsername);
  if (!username) throw new ProfileError('A username is needed.');
  if (username.length < 2) throw new ProfileError('That username is too short.');
  if (username.length > 40) throw new ProfileError('That username is too long.');
  if (!/^[a-z0-9._-]+$/.test(username)) {
    throw new ProfileError('Use letters, numbers, full stops, dashes or underscores.');
  }

  const taken = getUserByUsername(username);
  if (taken && taken.id !== userId) throw new ProfileError('That username is taken.', 409);

  getDb().prepare('UPDATE users SET username = ? WHERE id = ?').run(username, userId);
  const user = getUserById(userId);
  if (!user) throw new ProfileError('No such account.', 404);
  return user;
}

/**
 * Change your own password.
 *
 * The current one is required. Without it, an unattended open session is
 * enough to take an account over permanently, which is a far worse outcome
 * than the one leaving a screen unlocked usually earns.
 *
 * Every other session is cut off: `sessions_valid_from` moves to now, and a
 * token minted before that stops resolving. The caller's own session is
 * re-issued in the same response, so changing your password signs out the
 * other places you were signed in and not the one you are sitting at — which
 * is the whole reason people change a password in a hurry.
 */
export function changePassword(userId: string, currentPassword: string, next: string): User {
  const row = getDb()
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(userId) as { password_hash: string } | undefined;
  if (!row) throw new ProfileError('No such account.', 404);
  if (!verifyPassword(currentPassword, row.password_hash)) {
    throw new ProfileError('That is not your current password.', 403);
  }
  if (!next || next.length < 8) {
    throw new ProfileError('A new password needs at least 8 characters.');
  }
  if (next === currentPassword) {
    throw new ProfileError('That is the password you already have.');
  }

  getDb()
    .prepare('UPDATE users SET password_hash = ?, sessions_valid_from = ? WHERE id = ?')
    .run(hashPassword(next), new Date().toISOString(), userId);

  const user = getUserById(userId);
  if (!user) throw new ProfileError('No such account.', 404);
  return user;
}

/**
 * The moment before which this account's tokens no longer count.
 *
 * Null for an account that has never changed its password, which is the
 * common case and costs nothing to check.
 */
export function sessionsValidFrom(userId: string): string | null {
  const row = getDb()
    .prepare('SELECT sessions_valid_from FROM users WHERE id = ?')
    .get(userId) as { sessions_valid_from: string | null } | undefined;
  return row?.sessions_valid_from ?? null;
}
