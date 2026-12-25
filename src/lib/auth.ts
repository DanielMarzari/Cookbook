/**
 * Stateless signed-session helpers, usable from both the proxy middleware
 * (edge runtime) and route handlers. Uses Web Crypto only — no Node built-ins —
 * so it runs unchanged in the edge middleware.
 *
 * A session token is `${issuedAt}.${nonce}.${userId}.${role}.${hmac(payload)}`.
 * The HMAC is keyed by a server secret, so a token can't be forged without it.
 * Verification recomputes the HMAC and checks the token hasn't outlived
 * `maxAgeMs`.
 *
 * Identity travels INSIDE the token rather than being looked up per request,
 * because the proxy runs on the edge runtime and cannot open SQLite. The trade
 * is real and worth naming: deleting an account does not invalidate a cookie
 * already issued to it until that cookie expires. For a family cookbook that is
 * an acceptable price for gating sections at the edge; for anything with real
 * stakes it would not be.
 *
 * Tokens minted before accounts existed carried no identity. They fail to parse
 * here and are treated as invalid, which is the safe direction: everyone signs
 * in once more, with a name this time.
 */

const enc = new TextEncoder();

export type Role = 'owner' | 'member';

export interface SessionUser {
  id: string;
  role: Role;
}

/**
 * What a token actually says, including when it was minted.
 *
 * The time rides along so a caller with database access can refuse tokens
 * older than an account's last password change. The edge cannot do that check
 * -- it has no database -- which is exactly why the claim carries the raw
 * material rather than a verdict.
 */
export interface SessionClaim extends SessionUser {
  issuedAt: number;
}

/** Signing secret. Falls back to AUTH_PASSWORD so no new env var is required. */
export function getAuthSecret(): string | undefined {
  return process.env.AUTH_SECRET || process.env.AUTH_PASSWORD;
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

/** Constant-time-ish string compare to avoid leaking match length via timing. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function isRole(value: string): value is Role {
  return value === 'owner' || value === 'member';
}

export async function signSession(secret: string, user: SessionUser): Promise<string> {
  // The id is a UUID and the role one of two words, so neither can smuggle the
  // separator and shift the fields under the signature.
  const payload = `${Date.now()}.${crypto.randomUUID()}.${user.id}.${user.role}`;
  return `${payload}.${await hmac(secret, payload)}`;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Who the cookie says they are, or null if it does not hold up. */
export async function readSession(
  secret: string | undefined,
  token: string | undefined,
  maxAgeMs: number = THIRTY_DAYS_MS
): Promise<SessionClaim | null> {
  if (!secret || !token) return null;

  const lastDot = token.lastIndexOf('.');
  if (lastDot <= 0) return null;

  const payload = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);

  // Signature first: nothing in the payload is trusted enough to parse until the
  // HMAC says the payload is ours.
  const expected = await hmac(secret, payload);
  if (!safeEqual(sig, expected)) return null;

  const parts = payload.split('.');
  if (parts.length !== 4) return null;

  const [issued, , id, role] = parts;

  const issuedAt = parseInt(issued, 10);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > maxAgeMs) return null;

  if (!id || !isRole(role)) return null;

  return { id, role, issuedAt };
}

/** Does the cookie hold up at all, never mind who it is. */
export async function verifySession(
  secret: string | undefined,
  token: string | undefined,
  maxAgeMs: number = THIRTY_DAYS_MS
): Promise<boolean> {
  return (await readSession(secret, token, maxAgeMs)) !== null;
}
