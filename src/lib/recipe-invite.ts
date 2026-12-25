import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import { copyRecipeRow } from '@/lib/shares';
import { getUserById } from '@/lib/users';

/**
 * A recipe sent privately, to one person.
 *
 * The public /r/ link is readable by anyone who holds it. This is the other
 * kind: the page (/p/<token>) sits behind sign-in, so only someone with an
 * account here can open it at all. The first account to add the recipe claims
 * the link — after that it opens for them and nobody else, and forwarding it
 * gets the next person "this link has closed". Claiming on save rather than on
 * view means checking the link (or a glance at it) never burns it.
 *
 * It lasts 24 hours from when it was made, claimed or not. It is a handover,
 * not a standing window: the recipient adds the recipe to their own library
 * (a copy, as with every other share) and the link has done its job.
 */

const LIFETIME_MS = 24 * 60 * 60 * 1000;

export interface RecipeInvite {
  token: string;
  recipe_id: string;
  created_by: string;
  created_at: string;
  expires_at: string;
  claimed_by: string | null;
  claimed_at: string | null;
  revoked_at: string | null;
}

function makeToken(title: string): string {
  const stem =
    title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'recipe';
  // More entropy than the public link: this one is meant for exactly one person.
  return `${stem}-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

const isLive = (i: RecipeInvite, now = Date.now()) => !i.revoked_at && Date.parse(i.expires_at) > now;

/** A fresh link for one person. Each press makes a new one: one link, one recipient. */
export function createInvite(recipeId: string, createdBy: string): RecipeInvite | null {
  const db = getDb();
  const recipe = db.prepare('SELECT title FROM recipes WHERE id = ?').get(recipeId) as
    | { title: string }
    | undefined;
  if (!recipe) return null;

  const now = new Date();
  const invite: RecipeInvite = {
    token: makeToken(recipe.title ?? ''),
    recipe_id: recipeId,
    created_by: createdBy,
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + LIFETIME_MS).toISOString(),
    claimed_by: null,
    claimed_at: null,
    revoked_at: null,
  };
  db.prepare(
    `INSERT INTO recipe_invites (token, recipe_id, created_by, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(invite.token, invite.recipe_id, invite.created_by, invite.created_at, invite.expires_at);
  return invite;
}

/** The links for a recipe that still open, and who (if anyone) has each. */
export function liveInvites(recipeId: string): (RecipeInvite & { claimed_name: string | null })[] {
  const rows = getDb()
    .prepare('SELECT * FROM recipe_invites WHERE recipe_id = ? ORDER BY created_at DESC')
    .all(recipeId) as RecipeInvite[];
  return rows.filter((r) => isLive(r)).map((r) => {
    const u = r.claimed_by ? getUserById(r.claimed_by) : null;
    return { ...r, claimed_name: u ? u.display_name || u.username : null };
  });
}

/** Pull a link before it runs out. Only its maker can. */
export function revokeInvite(token: string, userId: string): void {
  getDb()
    .prepare('UPDATE recipe_invites SET revoked_at = ? WHERE token = ? AND created_by = ?')
    .run(new Date().toISOString(), token, userId);
}

export type InviteStanding =
  | { kind: 'closed' }
  | { kind: 'own'; recipeId: string; expiresAt: string }
  | { kind: 'yours'; recipeId: string; expiresAt: string; from: string; savedId: string | null };

/**
 * What opening the link means for this account. Viewing claims nothing.
 *
 * Expired, pulled, unknown, and claimed-by-someone-else all answer the same
 * "closed": none of them should tell a forwarded reader anything.
 */
export function openInvite(token: string, viewerId: string): InviteStanding {
  if (!token) return { kind: 'closed' };
  const db = getDb();
  const invite = db.prepare('SELECT * FROM recipe_invites WHERE token = ?').get(token) as
    | RecipeInvite
    | undefined;
  if (!invite || !isLive(invite)) return { kind: 'closed' };

  // The recipe may have been deleted since the link was made.
  if (!db.prepare('SELECT 1 FROM recipes WHERE id = ?').get(invite.recipe_id)) return { kind: 'closed' };

  if (invite.created_by === viewerId) {
    return { kind: 'own', recipeId: invite.recipe_id, expiresAt: invite.expires_at };
  }
  if (invite.claimed_by && invite.claimed_by !== viewerId) return { kind: 'closed' };

  const maker = getUserById(invite.created_by);
  // Library-wide, not per link: a copy that arrived through a shared cookbook
  // counts too, so the same recipe is never added twice.
  const copy = db
    .prepare('SELECT id FROM recipes WHERE owner_id = ? AND origin_recipe_id = ? ORDER BY created_at LIMIT 1')
    .get(viewerId, invite.recipe_id) as { id: string } | undefined;

  return {
    kind: 'yours',
    recipeId: invite.recipe_id,
    expiresAt: invite.expires_at,
    from: maker?.display_name || maker?.username || 'Somebody',
    savedId: copy?.id ?? null,
  };
}

/**
 * Put the recipe in the recipient's own library. Saving twice hands back the
 * copy already made, and never overwrites it.
 */
export function saveInvite(
  token: string,
  userId: string
): { recipeId: string; created: boolean } | { error: 'closed' | 'own' } {
  const standing = openInvite(token, userId);
  if (standing.kind === 'closed') return { error: 'closed' };
  if (standing.kind === 'own') return { error: 'own' };
  const db = getDb();
  return db.transaction(() => {
    // Claim it for this account. Atomic: if two people save at once, one wins
    // and the other finds the link closed.
    const claimed = db
      .prepare(
        `UPDATE recipe_invites SET claimed_by = ?, claimed_at = COALESCE(claimed_at, ?)
          WHERE token = ? AND (claimed_by IS NULL OR claimed_by = ?)`
      )
      .run(userId, new Date().toISOString(), token, userId);
    if (claimed.changes === 0) return { error: 'closed' as const };
    if (standing.savedId) return { recipeId: standing.savedId, created: false };
    return { recipeId: copyRecipeRow(standing.recipeId, userId), created: true };
  })();
}
