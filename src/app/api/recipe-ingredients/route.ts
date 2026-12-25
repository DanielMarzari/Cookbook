import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

import { RecipeIngredient } from '@/lib/types';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const { searchParams } = request.nextUrl;

    // An ingredient line is reached through its recipe, so the RECIPE's owner
    // is what decides. Baked into the base query, never appended.
    let query = 'SELECT * FROM recipe_ingredients WHERE recipe_id IN (SELECT id FROM recipes WHERE owner_id = ?)';
    const params: any[] = [user.id];

    const recipeId = searchParams.get('recipe_id');
    if (recipeId) {
      query += ' AND recipe_id = ?';
      params.push(recipeId);
    }

    query += ' ORDER BY order_index ASC';

    const stmt = db.prepare(query);
    const ingredients = stmt.all(...params) as RecipeIngredient[];

    return NextResponse.json(ingredients);
  } catch (error) {
    console.error('Error fetching recipe ingredients:', error);
    return NextResponse.json({ error: 'Failed to fetch recipe ingredients' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const ownsRecipe = (recipeId: string) =>
      !!db.prepare('SELECT 1 FROM recipes WHERE id = ? AND owner_id = ?').get(recipeId, user.id);
    const body = await request.json();

    // Handle batch insert
    if (Array.isArray(body)) {
      // Every line in the batch must land on a recipe of yours. Checked before
      // a single row is written, so a batch cannot be half-applied.
      const targets = [...new Set(body.map((i) => i?.recipe_id || ''))];
      if (targets.some((t) => !t || !ownsRecipe(t))) {
        return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });
      }
      const stmt = db.prepare(`
        INSERT INTO recipe_ingredients (
          id, recipe_id, ingredient_id, name, quantity, unit,
          notes, order_index, section, child_recipe_id, custom_calories, custom_protein,
          custom_carbs, custom_fat
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const results = body.map((item: any) => {
        const id = `ri_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        stmt.run(
          id,
          item.recipe_id || '',
          item.ingredient_id || null,
          item.name || '',
          item.quantity || 0,
          item.unit || '',
          item.notes || null,
          item.order_index || 0,
          item.section || null,
          item.child_recipe_id || null,
          item.custom_calories || null,
          item.custom_protein || null,
          item.custom_carbs || null,
          item.custom_fat || null
        );
        return { id, ...item };
      });

      return NextResponse.json(results);
    }

    // Single insert
    const id = `ri_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    if (!ownsRecipe(body.recipe_id || '')) {
      return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });
    }

    const stmt = db.prepare(`
      INSERT INTO recipe_ingredients (
        id, recipe_id, ingredient_id, name, quantity, unit,
        notes, order_index, custom_calories, custom_protein,
        custom_carbs, custom_fat
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      body.recipe_id || '',
      body.ingredient_id || null,
      body.name || '',
      body.quantity || 0,
      body.unit || '',
      body.notes || null,
      body.order_index || 0,
      body.custom_calories || null,
      body.custom_protein || null,
      body.custom_carbs || null,
      body.custom_fat || null
    );

    return NextResponse.json({ id, ...body });
  } catch (error) {
    console.error('Error creating recipe ingredient:', error);
    return NextResponse.json({ error: 'Failed to create recipe ingredient' }, { status: 500 });
  }
}

// Relink all recipe_ingredients rows whose name matches to a library ingredient.
export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const { name, ingredient_id } = await request.json();

    if (!name || !ingredient_id) {
      return NextResponse.json({ error: 'name and ingredient_id required' }, { status: 400 });
    }

    // Relinks by name across YOUR recipes only. Unscoped, cataloguing an
    // ingredient would have reached into every account's lines at once.
    const result = db
      .prepare(`UPDATE recipe_ingredients SET ingredient_id = ?
                 WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND recipe_id IN (SELECT id FROM recipes WHERE owner_id = ?)`)
      .run(ingredient_id, name, user.id);

    return NextResponse.json({ success: true, updated: result.changes });
  } catch (error) {
    console.error('Error linking recipe ingredients:', error);
    return NextResponse.json({ error: 'Failed to link recipe ingredients' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const { searchParams } = request.nextUrl;

    const recipeId = searchParams.get('recipe_id');
    if (recipeId) {
      db.prepare(`DELETE FROM recipe_ingredients WHERE recipe_id = ? AND recipe_id IN (SELECT id FROM recipes WHERE owner_id = ?)`).run(recipeId, user.id);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'recipe_id required' }, { status: 400 });
  } catch (error) {
    console.error('Error deleting recipe ingredients:', error);
    return NextResponse.json({ error: 'Failed to delete recipe ingredients' }, { status: 500 });
  }
}
