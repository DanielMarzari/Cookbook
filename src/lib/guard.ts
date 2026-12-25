/**
 * One gate, in front of everything that takes a recipe id.
 *
 * The routes under /api/recipes/[id] accept an id from the URL and act on it.
 * Before accounts that was harmless, because there was only ever one person's
 * recipe to name. Now an id is a guess anybody could make, so every one of
 * those handlers asks this first.
 *
 * A recipe that is not yours answers 404, not 403. "You may not touch this"
 * confirms the thing exists and that you found a real id; "there is nothing
 * here" tells a stranger nothing at all. The owner sees no difference either
 * way, since for them the two cases never both apply.
 */
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

const NOT_FOUND = { error: 'Recipe not found' };

/**
 * Returns a response to send straight back, or null to carry on.
 *
 * Shaped as "the refusal, or nothing" rather than a boolean so that a caller
 * who forgets to handle the result gets a type error instead of an open door.
 */
export async function denyUnlessMine(recipeId: string): Promise<NextResponse | null> {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const row = getDb()
    .prepare('SELECT owner_id FROM recipes WHERE id = ?')
    .get(recipeId) as { owner_id: string | null } | undefined;

  if (!row) return NextResponse.json(NOT_FOUND, { status: 404 });

  // A row with no owner is one the attribution sweep has not reached — which
  // means there was no owner account when it ran. Treat it as the owner's:
  // only the owner can be in that position, and a member must never inherit
  // a row by accident of timing.
  if (row.owner_id === null) {
    return user.role === 'owner' ? null : NextResponse.json(NOT_FOUND, { status: 404 });
  }

  return row.owner_id === user.id ? null : NextResponse.json(NOT_FOUND, { status: 404 });
}

/** The same question, for server components, which redirect rather than reply. */
export async function ownsRecipe(recipeId: string): Promise<boolean> {
  const user = await getSessionUser();
  if (!user) return false;

  const row = getDb()
    .prepare('SELECT owner_id FROM recipes WHERE id = ?')
    .get(recipeId) as { owner_id: string | null } | undefined;

  if (!row) return false;
  if (row.owner_id === null) return user.role === 'owner';
  return row.owner_id === user.id;
}
