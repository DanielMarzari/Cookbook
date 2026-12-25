import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

import { RecipeTag } from '@/lib/types';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const { searchParams } = request.nextUrl;
    let query = 'SELECT * FROM recipe_tags WHERE recipe_id IN (SELECT id FROM recipes WHERE owner_id = ?)';
    const params: any[] = [user.id];

    const recipeId = searchParams.get('recipe_id');
    if (recipeId) {
      query += ' AND recipe_id = ?';
      params.push(recipeId);
    }

    const stmt = db.prepare(query);
    const recipeTags = stmt.all(...params) as RecipeTag[];
    return NextResponse.json(recipeTags);
  } catch (error) {
    console.error('Error fetching recipe tags:', error);
    return NextResponse.json({ error: 'Failed to fetch recipe tags' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const body = await request.json();

    const stmt = db.prepare(`
      INSERT INTO recipe_tags (recipe_id, tag_id, auto_generated)
      VALUES (?, ?, ?)
    `);

    const mine = db
      .prepare('SELECT 1 FROM recipes WHERE id = ? AND owner_id = ?')
      .get(body.recipe_id, user.id);
    if (!mine) return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });

    stmt.run(body.recipe_id, body.tag_id, body.auto_generated ? 1 : 0);
    return NextResponse.json(body);
  } catch (error) {
    console.error('Error creating recipe tag:', error);
    return NextResponse.json({ error: 'Failed to create recipe tag' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const { searchParams } = request.nextUrl;

    const recipeId = searchParams.get('recipe_id');
    const tagId = searchParams.get('tag_id');

    if (recipeId && tagId) {
      db.prepare(`DELETE FROM recipe_tags WHERE recipe_id = ? AND tag_id = ? AND recipe_id IN (SELECT id FROM recipes WHERE owner_id = ?)`).run(recipeId, tagId, user.id);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'recipe_id and tag_id required' }, { status: 400 });
  } catch (error) {
    console.error('Error deleting recipe tag:', error);
    return NextResponse.json({ error: 'Failed to delete recipe tag' }, { status: 500 });
  }
}
