/**
 * Handing a cookbook or a source to somebody else.
 *
 * What crosses is a copy, not a view. The recipes land in the other account as
 * their own rows: they can rename them, change the amounts, delete them, and
 * none of it reaches back. That is the point — a family recipe someone cooks
 * from is theirs to cook from, not a window onto a library they do not own.
 *
 * The link is separate from an invitation on purpose. An invitation makes an
 * account and is spent on use; a share is reopenable, so sending the same link
 * again after adding three recipes to the cookbook brings those three across
 * and leaves the rest alone.
 */
import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';

export type ShareKind = 'collection' | 'source';

export interface Share {
  token: string;
  kind: ShareKind;
  subject_id: string;
  created_by: string | null;
  created_at: string | null;
  revoked_at: string | null;
}

export interface ShareSubject {
  kind: ShareKind;
  id: string;
  name: string;
  recipeCount: number;
}

function makeShareToken(name: string): string {
  const stem =
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'recipes';
  return `${stem}-${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

/** The recipes a share covers, as ids. The one definition both sides use. */
export function recipeIdsFor(kind: ShareKind, subjectId: string, ownerId: string): string[] {
  const db = getDb();

  const rows =
    kind === 'collection'
      ? (db
          .prepare(
            `SELECT r.id FROM recipes r
               JOIN collection_recipes cr ON cr.recipe_id = r.id
              WHERE cr.collection_id = ? AND r.owner_id = ?
              ORDER BY r.title`
          )
          .all(subjectId, ownerId) as { id: string }[])
      : (db
          .prepare('SELECT id FROM recipes WHERE source_id = ? AND owner_id = ? ORDER BY title')
          .all(subjectId, ownerId) as { id: string }[]);

  return rows.map((r) => r.id);
}

/** Everything the owner could share, with how much is in each. */
export function shareableSubjects(ownerId: string): ShareSubject[] {
  const db = getDb();

  const collections = (
    db
      .prepare(
        `SELECT c.id, c.name,
                (SELECT COUNT(*) FROM collection_recipes cr
                   JOIN recipes r ON r.id = cr.recipe_id
                  WHERE cr.collection_id = c.id AND r.owner_id = ?) AS n
           FROM collections c WHERE c.owner_id = ? ORDER BY c.name`
      )
      .all(ownerId, ownerId) as { id: string; name: string; n: number }[]
  ).map((c) => ({ kind: 'collection' as const, id: c.id, name: c.name, recipeCount: c.n }));

  const sources = (
    db
      .prepare(
        `SELECT s.id, s.name,
                (SELECT COUNT(*) FROM recipes r WHERE r.source_id = s.id AND r.owner_id = ?) AS n
           FROM sources s ORDER BY s.name`
      )
      .all(ownerId) as { id: string; name: string; n: number }[]
  )
    // A source with nothing of yours under it is not a thing to hand anybody.
    .filter((s) => s.n > 0)
    .map((s) => ({ kind: 'source' as const, id: s.id, name: s.name, recipeCount: s.n }));

  return [...collections, ...sources];
}

export function subjectName(kind: ShareKind, subjectId: string): string | null {
  const db = getDb();
  const row =
    kind === 'collection'
      ? (db.prepare('SELECT name FROM collections WHERE id = ?').get(subjectId) as { name: string } | undefined)
      : (db.prepare('SELECT name FROM sources WHERE id = ?').get(subjectId) as { name: string } | undefined);
  return row?.name ?? null;
}

/**
 * One link per thing shared.
 *
 * Asking twice for the same cookbook hands back the link already sent rather
 * than minting a second one, so a link in somebody's messages keeps working.
 */
export function createShare(kind: ShareKind, subjectId: string, createdBy: string): Share {
  const db = getDb();

  const existing = db
    .prepare('SELECT * FROM shares WHERE kind = ? AND subject_id = ? AND revoked_at IS NULL')
    .get(kind, subjectId) as Share | undefined;
  if (existing) return existing;

  const share: Share = {
    token: makeShareToken(subjectName(kind, subjectId) || kind),
    kind,
    subject_id: subjectId,
    created_by: createdBy,
    created_at: new Date().toISOString(),
    revoked_at: null,
  };

  db.prepare(
    `INSERT INTO shares (token, kind, subject_id, created_by, created_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, NULL)`
  ).run(share.token, share.kind, share.subject_id, share.created_by, share.created_at);

  return share;
}

export function getShare(token: string): Share | null {
  if (!token) return null;
  const row = getDb()
    .prepare('SELECT * FROM shares WHERE token = ? AND revoked_at IS NULL')
    .get(token) as Share | undefined;
  return row ?? null;
}

export function listShares(ownerId: string): Share[] {
  return getDb()
    .prepare('SELECT * FROM shares WHERE created_by = ? AND revoked_at IS NULL ORDER BY created_at DESC')
    .all(ownerId) as Share[];
}

export function revokeShare(token: string, ownerId: string): void {
  getDb()
    .prepare('UPDATE shares SET revoked_at = ? WHERE token = ? AND created_by = ?')
    .run(new Date().toISOString(), token, ownerId);
}

/** The columns a copied recipe carries over, and the ones it deliberately doesn't. */
const COPIED_COLUMNS = [
  'title', 'description', 'image_url', 'cuisine_type', 'origin', 'difficulty',
  'prep_time_minutes', 'cook_time_minutes', 'total_time_minutes', 'servings',
  'instructions', 'source_url', 'source_name', 'source_author', 'source_type',
  'notes', 'yield_quantity', 'yield_unit', 'meal_type', 'craft', 'menu_name',
  'source_id', 'image_rotation', 'image_position', 'image_zoom',
] as const;

export interface CopyResult {
  copied: number;
  alreadyHad: number;
  subject: string;
}

/**
 * One recipe, copied into somebody else's library: the row, its lines and its
 * photos. Marks start clean -- not a favourite, not signature, not cooked yet,
 * not theirs by authorship -- and origin_recipe_id points back at the original
 * so the same recipe is never handed over twice. Returns the new id.
 *
 * Call inside a transaction when copying several.
 */
export function copyRecipeRow(sourceId: string, recipientId: string): string {
  const db = getDb();
  // The same list on both sides of the INSERT ... SELECT: these columns are
  // read straight off the original row rather than bound as parameters.
  const cols = COPIED_COLUMNS.join(', ');
  const newId = `recipe_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO recipes (id, ${cols}, created_at, updated_at, owner_id, origin_recipe_id,
                          is_favorite, is_signature, status, is_mine)
     SELECT ?, ${cols}, ?, ?, ?, ?, 0, 0, 'new', 0
       FROM recipes WHERE id = ?`
  ).run(newId, now, now, recipientId, sourceId, sourceId);

  // The lines, with their ingredient links intact so nutrition resolves
  // against the same shared library on the other side.
  db.prepare(
    `INSERT INTO recipe_ingredients
       (id, recipe_id, ingredient_id, name, quantity, unit, notes, order_index, section,
        custom_calories, custom_protein, custom_carbs, custom_fat)
     SELECT lower(hex(randomblob(8))), ?, ingredient_id, name, quantity, unit, notes,
            order_index, section, custom_calories, custom_protein, custom_carbs, custom_fat
       FROM recipe_ingredients WHERE recipe_id = ? ORDER BY order_index`
  ).run(newId, sourceId);

  db.prepare(
    `INSERT INTO recipe_photos (id, recipe_id, url, sort_order, created_at)
     SELECT lower(hex(randomblob(8))), ?, url, sort_order, ?
       FROM recipe_photos WHERE recipe_id = ?`
  ).run(newId, now, sourceId);

  return newId;
}

/**
 * Copy everything a share covers into another account.
 *
 * Re-openable without duplicating: a recipe already copied from the same
 * original is left exactly as it is, however much the recipient has changed it
 * since. Reopening a link must never undo somebody's edits -- that is the
 * difference between "here are the new ones" and "here is mine again".
 *
 * Variations do not come across on their own. A branch of a recipe is a branch
 * of a conversation about that recipe, and copying four of them into somebody
 * else's library hands them an argument rather than a dish.
 */
export function copyShareInto(share: Share, recipientId: string): CopyResult {
  const db = getDb();

  const owner = share.created_by;
  if (!owner) return { copied: 0, alreadyHad: 0, subject: '' };

  const sourceIds = recipeIdsFor(share.kind, share.subject_id, owner);
  const subject = subjectName(share.kind, share.subject_id) || 'recipes';

  const already = new Set(
    (
      db
        .prepare('SELECT origin_recipe_id FROM recipes WHERE owner_id = ? AND origin_recipe_id IS NOT NULL')
        .all(recipientId) as { origin_recipe_id: string }[]
    ).map((r) => r.origin_recipe_id)
  );

  const toCopy = sourceIds.filter((id) => !already.has(id));

  const run = db.transaction(() => {
    for (const sourceId of toCopy) copyRecipeRow(sourceId, recipientId);
  });
  run();

  return { copied: toCopy.length, alreadyHad: sourceIds.length - toCopy.length, subject };
}

/**
 * Remember that somebody took a share, so it can keep giving.
 *
 * A share is a standing arrangement rather than a one-off handover: recipes
 * added to the cookbook afterwards reach everyone who took it, which is what
 * people mean by "I shared my family recipes with her". Without this row the
 * link would be a snapshot, and every recipe added later would need the link
 * sending again.
 */
export function recordAcceptance(token: string, userId: string): void {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO share_acceptances (token, user_id, accepted_at, last_synced_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(token, user_id) DO UPDATE SET last_synced_at = excluded.last_synced_at`
    )
    .run(token, userId, now, now);
}

/**
 * How many seconds to leave between sweeps for one account.
 *
 * Short enough that a recipe added now turns up on the other side within a
 * minute, long enough that loading the library twenty times in a row does not
 * sweep twenty times. Nobody is watching for a recipe to land the same second
 * it is written.
 */
const SYNC_INTERVAL_MS = 30_000;

/**
 * Bring across anything added to a share since this account last looked.
 *
 * Pull rather than push: when the owner adds a recipe there is nothing to
 * notify, and the next time the recipient opens their library the new ones are
 * simply there. That also means a recipe added while somebody was away for a
 * month still arrives, and a sweep that fails is retried for free by the next
 * one -- neither is true of a push.
 *
 * Revoking a share stops it: `getShare` refuses a revoked token, so the sweep
 * skips it and what already arrived stays where it is.
 *
 * Returns how many new recipes landed, which is zero on almost every call.
 */
export function syncAcceptedShares(userId: string, force = false): number {
  const db = getDb();
  const cutoff = new Date(Date.now() - SYNC_INTERVAL_MS).toISOString();

  const due = db
    .prepare(
      `SELECT token FROM share_acceptances
        WHERE user_id = ? ${force ? '' : 'AND (last_synced_at IS NULL OR last_synced_at < ?)'}`
    )
    .all(...(force ? [userId] : [userId, cutoff])) as { token: string }[];

  if (due.length === 0) return 0;

  const now = new Date().toISOString();
  const touch = db.prepare(
    'UPDATE share_acceptances SET last_synced_at = ? WHERE token = ? AND user_id = ?'
  );

  let copied = 0;
  for (const { token } of due) {
    // Stamp the sweep whether or not it finds anything, so a share whose
    // subject has gone does not get re-examined on every single request.
    touch.run(now, token, userId);
    const share = getShare(token);
    if (!share || share.created_by === userId) continue;
    try {
      copied += copyShareInto(share, userId).copied;
    } catch (error) {
      console.error('Share sync failed for', token, error);
    }
  }
  return copied;
}

/** The shares an account has taken, for showing them where their copies came from. */
export function acceptedShares(userId: string): { token: string; accepted_at: string | null }[] {
  return getDb()
    .prepare('SELECT token, accepted_at FROM share_acceptances WHERE user_id = ?')
    .all(userId) as { token: string; accepted_at: string | null }[];
}
