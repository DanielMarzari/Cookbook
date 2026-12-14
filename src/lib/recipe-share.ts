import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import type { InstructionStep, Recipe, RecipeIngredient } from '@/lib/types';

/**
 * Read-only recipe links.
 *
 * A share token is the only thing between a stranger and the recipe, since the
 * page it opens sits outside the site password — so it is a readable stem plus
 * real entropy, not a tidy guessable one. "chocolate-babka" would be found by
 * anyone who tried twice.
 *
 * Unlike the invitation, nothing here writes, so there is no public API to go
 * with it: the page is a server component that reads the database directly.
 * The narrowest thing that works is nothing at all.
 */
export function makeShareToken(title: string): string {
  const stem =
    title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'recipe';
  return `${stem}-${randomUUID().replace(/-/g, '').slice(0, 10)}`;
}

/** Everything the shared page shows, and nothing else the row happens to hold. */
export type SharedRecipe = {
  title: string;
  description?: string;
  image_url?: string;
  cuisine_type?: string;
  difficulty?: string;
  prep_time_minutes: number;
  cook_time_minutes: number;
  servings: number;
  notes?: string;
  source_name?: string;
  source_author?: string;
  source_url?: string;
  instructions: InstructionStep[];
  ingredients: Pick<RecipeIngredient, 'name' | 'quantity' | 'unit' | 'notes' | 'section'>[];
  photo?: string;
  /** The cookbooks this recipe sits in — what the printed sheet is signed with. */
  collections: string[];
};

type RecipeRow = Recipe & { share_token?: string | null; instructions: unknown };

/** The token the link carries, minting one the first time it is asked for. */
export function ensureShareToken(recipeId: string): string | null {
  const db = getDb();
  const row = db
    .prepare('SELECT id, title, share_token FROM recipes WHERE id = ?')
    .get(recipeId) as { id: string; title: string; share_token: string | null } | undefined;
  if (!row) return null;
  if (row.share_token) return row.share_token;

  const token = makeShareToken(row.title ?? '');
  db.prepare('UPDATE recipes SET share_token = ? WHERE id = ?').run(token, recipeId);
  return token;
}

/** Pull the link. Anyone still holding it gets a 404, same as a wrong guess. */
export function revokeShareToken(recipeId: string): void {
  getDb().prepare('UPDATE recipes SET share_token = NULL WHERE id = ?').run(recipeId);
}

export function getShareToken(recipeId: string): string | null {
  const row = getDb()
    .prepare('SELECT share_token FROM recipes WHERE id = ?')
    .get(recipeId) as { share_token: string | null } | undefined;
  return row?.share_token ?? null;
}

/** The whole of what a holder of the link may read. */
export function getSharedRecipe(token: string): SharedRecipe | null {
  if (!token) return null;
  const db = getDb();
  const recipe = db
    .prepare('SELECT * FROM recipes WHERE share_token = ?')
    .get(token) as RecipeRow | undefined;
  if (!recipe) return null;

  const ingredients = db
    .prepare(
      `SELECT name, quantity, unit, notes, section FROM recipe_ingredients
       WHERE recipe_id = ? ORDER BY order_index ASC`
    )
    .all(recipe.id) as SharedRecipe['ingredients'];

  // The recipe's own picture if it has one, otherwise the first of its gallery.
  let photo = recipe.image_url || undefined;
  if (!photo) {
    const first = db
      .prepare(
        'SELECT url FROM recipe_photos WHERE recipe_id = ? ORDER BY sort_order ASC, created_at ASC LIMIT 1'
      )
      .get(recipe.id) as { url: string } | undefined;
    photo = first?.url;
  }

  const collections = (
    db
      .prepare(
        `SELECT c.name FROM collection_recipes cr
         JOIN collections c ON c.id = cr.collection_id
         WHERE cr.recipe_id = ? ORDER BY c.name`
      )
      .all(recipe.id) as { name: string }[]
  )
    .map((r) => r.name)
    .filter(Boolean);

  let instructions: InstructionStep[] = [];
  try {
    const parsed =
      typeof recipe.instructions === 'string' ? JSON.parse(recipe.instructions) : recipe.instructions;
    if (Array.isArray(parsed)) instructions = parsed as InstructionStep[];
  } catch {
    instructions = [];
  }

  return {
    title: recipe.title,
    description: recipe.description || undefined,
    image_url: photo,
    cuisine_type: recipe.cuisine_type || undefined,
    difficulty: recipe.difficulty || undefined,
    prep_time_minutes: recipe.prep_time_minutes ?? 0,
    cook_time_minutes: recipe.cook_time_minutes ?? 0,
    servings: recipe.servings ?? 0,
    notes: recipe.notes || undefined,
    source_name: recipe.source_name || undefined,
    source_author: recipe.source_author || undefined,
    source_url: recipe.source_url || undefined,
    instructions,
    ingredients,
    photo,
    collections,
  };
}
