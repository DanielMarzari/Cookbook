import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { denyUnlessMine } from '@/lib/guard';
import { getSessionUser } from '@/lib/session';
import { baseIdOf } from '@/lib/variations';

/**
 * Send my version of a shared recipe back to the person it came from.
 *
 * Deliberately a button and not a consequence of saving. A copy is yours to
 * change — halving the sugar on a Tuesday is not a proposal, and a system that
 * treated it as one would make every edit a small act of publishing. So edits
 * stay private until you decide otherwise, and this is the deciding.
 *
 * What arrives on the other side is a BRANCH, never an overwrite. Their recipe
 * is untouched; a variation appears beside it, labelled with your name, and the
 * recipe page already knows how to show what differs between a base and its
 * branches.
 *
 * Sending twice updates the branch already there rather than stacking up a new
 * one each time. The branch tracks your copy; it is not a history of your
 * Tuesdays.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const denied = await denyUnlessMine(id);
  if (denied) return denied;

  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getDb();

  const mine = db
    .prepare('SELECT id, title, origin_recipe_id FROM recipes WHERE id = ?')
    .get(id) as { id: string; title: string; origin_recipe_id: string | null } | undefined;

  if (!mine?.origin_recipe_id) {
    return NextResponse.json(
      { error: 'This recipe did not come from anybody, so there is nowhere to send it.' },
      { status: 400 }
    );
  }

  const original = db
    .prepare('SELECT id, owner_id FROM recipes WHERE id = ?')
    .get(mine.origin_recipe_id) as { id: string; owner_id: string | null } | undefined;

  if (!original || !original.owner_id) {
    return NextResponse.json(
      { error: 'The recipe this came from is gone.' },
      { status: 404 }
    );
  }
  if (original.owner_id === user.id) {
    return NextResponse.json({ error: 'That is already your own recipe.' }, { status: 400 });
  }

  // Families are flat on purpose (see variations.ts): a version of a version
  // becomes a sibling, so attach to the base rather than to whatever branch
  // the copy happened to be taken from.
  const baseId = baseIdOf(db, original.id);
  const label = `${user.display_name || user.username}’s version`;
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT id FROM recipes WHERE parent_recipe_id = ? AND origin_recipe_id = ?')
    .get(baseId, mine.id) as { id: string } | undefined;

  const branchId = existing?.id ?? `recipe_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

  const send = db.transaction(() => {
    if (existing) {
      db.prepare(
        `UPDATE recipes SET
           title = (SELECT title FROM recipes WHERE id = @mine),
           description = (SELECT description FROM recipes WHERE id = @mine),
           instructions = (SELECT instructions FROM recipes WHERE id = @mine),
           notes = (SELECT notes FROM recipes WHERE id = @mine),
           servings = (SELECT servings FROM recipes WHERE id = @mine),
           prep_time_minutes = (SELECT prep_time_minutes FROM recipes WHERE id = @mine),
           cook_time_minutes = (SELECT cook_time_minutes FROM recipes WHERE id = @mine),
           total_time_minutes = (SELECT total_time_minutes FROM recipes WHERE id = @mine),
           yield_quantity = (SELECT yield_quantity FROM recipes WHERE id = @mine),
           yield_unit = (SELECT yield_unit FROM recipes WHERE id = @mine),
           variation_of_label = @label,
           updated_at = @now
         WHERE id = @branch`
      ).run({ mine: mine.id, label, now, branch: branchId });
    } else {
      db.prepare(
        `INSERT INTO recipes (
           id, title, description, image_url, cuisine_type, origin, difficulty,
           prep_time_minutes, cook_time_minutes, total_time_minutes, servings,
           instructions, source_url, source_name, source_author, source_type,
           notes, yield_quantity, yield_unit, meal_type, craft, source_id,
           parent_recipe_id, variation_of_label, origin_recipe_id, contributed_by,
           is_favorite, is_signature, status, is_mine, created_at, updated_at,
           -- The branch lives in THEIR library, so it is theirs. That is what
           -- makes it visible on their recipe page at all.
           owner_id
         )
         SELECT ?, title, description, NULL, cuisine_type, origin, difficulty,
                prep_time_minutes, cook_time_minutes, total_time_minutes, servings,
                instructions, source_url, source_name, source_author, source_type,
                notes, yield_quantity, yield_unit, meal_type, craft, source_id,
                ?, ?, ?, ?, 0, 0, 'new', 0, ?, ?, ?
           FROM recipes WHERE id = ?`
      ).run(branchId, baseId, label, mine.id, user.id, now, now, original.owner_id, mine.id);
    }

    // The lines are replaced wholesale rather than diffed: this branch mirrors
    // the copy as it stands now, and a half-updated ingredient list would be
    // a worse thing to hand somebody than a replaced one.
    db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id = ?').run(branchId);
    db.prepare(
      `INSERT INTO recipe_ingredients
         (id, recipe_id, ingredient_id, name, quantity, unit, notes, order_index, section,
          custom_calories, custom_protein, custom_carbs, custom_fat)
       SELECT lower(hex(randomblob(8))), ?, ingredient_id, name, quantity, unit, notes,
              order_index, section, custom_calories, custom_protein, custom_carbs, custom_fat
         FROM recipe_ingredients WHERE recipe_id = ? ORDER BY order_index`
    ).run(branchId, mine.id);
  });

  send();

  return NextResponse.json({
    ok: true,
    updated: !!existing,
    branchId,
    label,
  });
}
