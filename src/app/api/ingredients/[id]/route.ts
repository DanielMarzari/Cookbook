import { NextRequest, NextResponse } from 'next/server';
import { getDb, hydrateIngredient } from '@/lib/db';
import { Ingredient } from '@/lib/types';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const db = getDb();

    const stmt = db.prepare('SELECT * FROM ingredients WHERE id = ?');
    const ingredient = stmt.get(id) as Ingredient;

    if (!ingredient) {
      return NextResponse.json({ error: 'Ingredient not found' }, { status: 404 });
    }

    return NextResponse.json(hydrateIngredient(ingredient));
  } catch (error) {
    console.error('Error fetching ingredient:', error);
    return NextResponse.json({ error: 'Failed to fetch ingredient' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const db = getDb();
    const body = await request.json();
    const now = new Date().toISOString();

    const stmt = db.prepare(`
      UPDATE ingredients SET
        name = COALESCE(?, name),
        brand = COALESCE(?, brand),
        category = COALESCE(?, category),
        calories_per_100g = COALESCE(?, calories_per_100g),
        protein_per_100g = COALESCE(?, protein_per_100g),
        carbs_per_100g = COALESCE(?, carbs_per_100g),
        fat_per_100g = COALESCE(?, fat_per_100g),
        fiber_per_100g = COALESCE(?, fiber_per_100g),
        sugar_per_100g = COALESCE(?, sugar_per_100g),
        sodium_per_100g = COALESCE(?, sodium_per_100g),
        custom_nutrition = COALESCE(?, custom_nutrition),
        image_url = COALESCE(?, image_url),
        barcode = COALESCE(?, barcode),
        fdc_id = COALESCE(?, fdc_id),
        aliases = COALESCE(?, aliases),
        is_custom = COALESCE(?, is_custom),
        updated_at = ?
      WHERE id = ?
    `);

    stmt.run(
      body.name || null,
      body.brand || null,
      body.category || null,
      body.calories_per_100g !== undefined ? body.calories_per_100g : null,
      body.protein_per_100g !== undefined ? body.protein_per_100g : null,
      body.carbs_per_100g !== undefined ? body.carbs_per_100g : null,
      body.fat_per_100g !== undefined ? body.fat_per_100g : null,
      body.fiber_per_100g !== undefined ? body.fiber_per_100g : null,
      body.sugar_per_100g !== undefined ? body.sugar_per_100g : null,
      body.sodium_per_100g !== undefined ? body.sodium_per_100g : null,
      body.custom_nutrition ? JSON.stringify(body.custom_nutrition) : null,
      body.image_url || null,
      body.barcode || null,
      body.fdc_id || null,
      body.aliases ? JSON.stringify(body.aliases) : null,
      body.is_custom !== undefined ? (body.is_custom ? 1 : 0) : null,
      now,
      id
    );

    // The weights sit outside the COALESCE pattern above, which can set a field
    // but never clear one. A wrong gram weight has to be removable — leaving it
    // in place would keep reporting a number the recipe never meant — so these
    // two are written only when the request mentions them, and written through.
    if ('unit_grams' in body) {
      db.prepare('UPDATE ingredients SET unit_grams = ? WHERE id = ?').run(
        body.unit_grams ? JSON.stringify(body.unit_grams) : null,
        id
      );
    }
    if ('cup_grams' in body) {
      db.prepare('UPDATE ingredients SET cup_grams = ? WHERE id = ?').run(
        body.cup_grams != null && body.cup_grams !== '' ? Number(body.cup_grams) : null,
        id
      );
    }

    const getStmt = db.prepare('SELECT * FROM ingredients WHERE id = ?');
    const updated = getStmt.get(id) as Ingredient;

    return NextResponse.json(hydrateIngredient(updated));
  } catch (error) {
    console.error('Error updating ingredient:', error);
    return NextResponse.json({ error: 'Failed to update ingredient' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const db = getDb();

    // Unlink any recipe_ingredients pointing here first — otherwise the
    // foreign key constraint (PRAGMA foreign_keys = ON) rejects the delete.
    // The rows keep their free-text name; they just become "unmatched" again.
    const unlinkAndDelete = db.transaction((ingredientId: string) => {
      db.prepare('UPDATE recipe_ingredients SET ingredient_id = NULL WHERE ingredient_id = ?').run(ingredientId);
      db.prepare('DELETE FROM ingredients WHERE id = ?').run(ingredientId);
    });
    unlinkAndDelete(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting ingredient:', error);
    return NextResponse.json({ error: 'Failed to delete ingredient' }, { status: 500 });
  }
}
