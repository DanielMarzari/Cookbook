import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireUser, Unauthorized } from '@/lib/session';

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const db = getDb();
    const { searchParams } = request.nextUrl;
    // Confined to the caller's own cookbooks and recipes. Written into the
    // base query rather than appended, so a later branch cannot forget it.
    let query =
      `SELECT * FROM collection_recipes
        WHERE collection_id IN (SELECT id FROM collections WHERE owner_id = ?)
          AND recipe_id IN (SELECT id FROM recipes WHERE owner_id = ?)`;
    const params: any[] = [user.id, user.id];

    const collectionId = searchParams.get('collection_id');
    if (collectionId) {
      query += ' AND collection_id = ?';
      params.push(collectionId);
    }

    const stmt = db.prepare(query);
    const results = stmt.all(...params);
    return NextResponse.json(results);
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error fetching collection recipes:', error);
    return NextResponse.json({ error: 'Failed to fetch collection recipes' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const db = getDb();
    const body = await request.json();

    // Both ends are checked in the statement itself rather than in a prior
    // query: the cookbook must be yours and so must the recipe, or no row is
    // written at all. Done as one statement so there is no gap between the
    // check and the write, and no path where a filed id is taken on trust.
    const result = db
      .prepare(
        `INSERT OR IGNORE INTO collection_recipes (collection_id, recipe_id)
         SELECT ?, ?
          WHERE EXISTS (SELECT 1 FROM collections WHERE id = ? AND owner_id = ?)
            AND EXISTS (SELECT 1 FROM recipes WHERE id = ? AND owner_id = ?)`
      )
      .run(
        body.collection_id,
        body.recipe_id,
        body.collection_id,
        user.id,
        body.recipe_id,
        user.id
      );

    if (result.changes === 0) {
      // Either it was already filed there, or one of the two is not yours.
      // Both read as "nothing to do" from here; the second is a 404 because
      // saying "not yours" would confirm the thing exists.
      const already = db
        .prepare(
          `SELECT 1 FROM collection_recipes
            WHERE collection_id = ? AND recipe_id = ?
              AND collection_id IN (SELECT id FROM collections WHERE owner_id = ?)`
        )
        .get(body.collection_id, body.recipe_id, user.id);
      if (!already) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    return NextResponse.json(body);
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error creating collection recipe:', error);
    return NextResponse.json({ error: 'Failed to create collection recipe' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser();
    const db = getDb();
    const { searchParams } = request.nextUrl;

    const collectionId = searchParams.get('collection_id');
    const recipeId = searchParams.get('recipe_id');

    if (collectionId && recipeId) {
      const result = db
        .prepare(
          `DELETE FROM collection_recipes
            WHERE collection_id = ? AND recipe_id = ?
              AND collection_id IN (SELECT id FROM collections WHERE owner_id = ?)`
        )
        .run(collectionId, recipeId, user.id);
      if (result.changes === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'collection_id and recipe_id required' }, { status: 400 });
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Error deleting collection recipe:', error);
    return NextResponse.json({ error: 'Failed to delete collection recipe' }, { status: 500 });
  }
}
