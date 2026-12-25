import { NextRequest, NextResponse } from 'next/server';
import { getDb, hydrateRecipe, toFtsQuery } from '@/lib/db';
import { Recipe } from '@/lib/types';
import { resolvePhoto } from '@/lib/variations';
import { requireUser, Unauthorized } from '@/lib/session';
import { visibleRecipesClause } from '@/lib/contributors';
import { syncAcceptedShares } from '@/lib/shares';
import { CUISINE_FUSION_SQL, CUISINE_MEMBER_SQL, FUSION_FILTER } from '@/lib/cuisine';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = request.nextUrl;
    const user = await requireUser();

    // Every recipe is returned, variations included — hiding them here would take
    // them out of search, the planner, grocery and collections too. Each row
    // carries how many branches it has; the home grid is the only surface that
    // folds variations into their base, and it does that itself.
    let query = `SELECT r.*,
        (SELECT COUNT(*) FROM recipes v WHERE v.parent_recipe_id = r.id) AS variation_count,
        (SELECT s.featured FROM sources s WHERE s.id = r.source_id) AS source_featured,
        (SELECT s.name FROM sources s WHERE s.id = r.source_id) AS source_label
      FROM recipes r WHERE r.owner_id = ?`;
    // The owner filter is the first parameter and is never optional. Written
    // into the base query rather than appended as a condition, so a future
    // branch that forgets to add it cannot exist.
    // Anything added to a cookbook shared with this account since they last
    // looked. Swept here, on the way into the library, because that is where
    // somebody would expect to find a recipe that was shared with them --
    // and it is throttled, so this costs nothing on all but one load a minute.
    syncAcceptedShares(user.id);

    const params: any[] = [user.id];

    // Versions sent by somebody whose contributions you have hidden. Applied
    // here, beside the owner filter, so it reaches search, the planner,
    // grocery and collections at once -- the setting says site-wide, and this
    // is where site-wide actually means something.
    const visible = visibleRecipesClause(user.id, 'r');
    query += visible.clause;
    params.push(...visible.params);

    // The branch count above must not advertise versions that are hidden, or
    // a recipe reads "1 variation" and then shows none.
    if (visible.clause) {
      query = query.replace(
        'WHERE v.parent_recipe_id = r.id',
        `WHERE v.parent_recipe_id = r.id${visibleRecipesClause(user.id, 'v').clause}`
      );
      params.unshift(...visible.params);
    }

    const search = searchParams.get('search');
    if (search) {
      const ftsQuery = toFtsQuery(search);
      if (ftsQuery) {
        // Full-text match against title + description via the FTS5 index.
        query += ' AND id IN (SELECT recipe_id FROM recipes_fts WHERE recipes_fts MATCH ?)';
        params.push(ftsQuery);
      } else {
        // Search was all punctuation/symbols — match nothing rather than everything.
        query += ' AND 0';
      }
    }

    const cuisine = searchParams.get('cuisine');
    if (cuisine) {
      // Case-insensitive: FilterBar sends lowercase but DB stores Title case.
      // A fusion recipe ("Italian, Chinese") turns up under each of its
      // cuisines, and "fusion" itself means any recipe with more than one.
      if (cuisine.toLowerCase() === FUSION_FILTER) {
        query += ` AND ${CUISINE_FUSION_SQL}`;
      } else {
        query += ` AND ${CUISINE_MEMBER_SQL}`;
        params.push(cuisine);
      }
    }

    const craft = searchParams.get('craft');
    if (craft) {
      // The second axis. Combines with cuisine rather than replacing it, so
      // "Jewish" and "Baking" together give you the challah and not the rest.
      query += ' AND LOWER(craft) = LOWER(?)';
      params.push(craft);
    }

    if (searchParams.get('signature') === '1') {
      // Per row, so a branch can be the signature while its base is not.
      query += ' AND is_signature = 1';
    }

    if (searchParams.get('mine') === '1') {
      // Yours, in the row that already answers "whose is this".
      query += ' AND is_mine = 1';
    }

    const difficulty = searchParams.get('difficulty');
    if (difficulty) {
      query += ' AND difficulty = ?';
      params.push(difficulty);
    }

    const maxTime = searchParams.get('maxTime');
    if (maxTime) {
      query += ' AND total_time_minutes <= ?';
      params.push(parseInt(maxTime));
    }

    query += ' ORDER BY created_at DESC';

    const stmt = db.prepare(query);
    const recipes = (stmt.all(...params) as Recipe[]).map(hydrateRecipe).map((r) => resolvePhoto(db, r as never) as Recipe);

    // Attach each base's variations in one extra query, so a branched tile can
    // collage their photos without the grid firing a request per card.
    const branched = recipes.filter((r) => (r.variation_count || 0) > 0);
    if (branched.length > 0) {
      const placeholders = branched.map(() => '?').join(',');
      const rows = db.prepare(
        `SELECT id, title, image_url, variation_of_label, parent_recipe_id
         FROM recipes WHERE parent_recipe_id IN (${placeholders}) ORDER BY created_at`
      ).all(...branched.map((r) => r.id)) as {
        id: string; title: string; image_url: string | null;
        variation_of_label: string | null; parent_recipe_id: string;
      }[];
      const byParent = new Map<string, typeof rows>();
      for (const v of rows) {
        if (!byParent.has(v.parent_recipe_id)) byParent.set(v.parent_recipe_id, []);
        byParent.get(v.parent_recipe_id)!.push(v);
      }
      for (const r of branched) {
        (r as Recipe & { variations?: unknown }).variations = byParent.get(r.id) || [];
      }
    }

    return NextResponse.json(recipes);
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error('Error fetching recipes:', error);
    return NextResponse.json({ error: 'Failed to fetch recipes' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const user = await requireUser();
    const body = await request.json();

    const stmt = db.prepare(`
      INSERT INTO recipes (
        id, title, description, image_url, cuisine_type, origin,
        difficulty, prep_time_minutes, cook_time_minutes, total_time_minutes,
        servings, instructions, source_url, source_name, source_author,
        source_type, is_favorite, status, image_rotation, image_position, image_zoom,
        notes, yield_quantity, yield_unit, meal_type, craft, menu_name, is_mine, source_id, created_at, updated_at,
        owner_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const id = `recipe_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date().toISOString();

    const result = stmt.run(
      id,
      body.title || '',
      body.description || null,
      body.image_url || null,
      body.cuisine_type || null,
      body.origin || null,
      body.difficulty || 'medium',
      body.prep_time_minutes || 0,
      body.cook_time_minutes || 0,
      body.total_time_minutes || 0,
      body.servings || null,
      JSON.stringify(body.instructions || []),
      body.source_url || null,
      body.source_name || null,
      body.source_author || null,
      body.source_type || 'user',
      body.is_favorite ? 1 : 0,
      body.status || 'new',
      body.image_rotation || 0,
      body.image_position || null,
      body.image_zoom || null,
      body.notes || null,
      body.yield_quantity || null,
      body.yield_unit || null,
      body.meal_type || null,
      body.craft || null,
      body.menu_name || null,
      body.is_mine ? 1 : 0,
      body.source_id || null,
      now,
      now,
      // Never from the body: a recipe belongs to whoever is signed in, not to
      // whoever the request says.
      user.id
    );

    return NextResponse.json({ id, ...body, created_at: now, updated_at: now });
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error('Error creating recipe:', error);
    return NextResponse.json({ error: 'Failed to create recipe' }, { status: 500 });
  }
}
