/**
 * The loose ends in the library, found rather than listed.
 *
 * Every item on the to-do page is derived from the data on each render. There
 * is no task table and nothing to keep in sync: fill in a recipe's servings and
 * the item is gone next time the page loads, because the thing that produced it
 * is no longer true. The only state kept is a dismissal — see `todo_dismissals`
 * in the schema — for the gaps that are deliberate. A syrup written in parts
 * has no servings on purpose, and the list should be told so once and then
 * stop asking.
 *
 * Checks earn their place by being actionable. A gap you cannot close from the
 * app is not a to-do, it is a complaint, so nothing here points at a field with
 * no editor behind it.
 */
import { getDb, hydrateIngredient, hydrateRecipe } from './db';
import { convertUnitToGrams } from './units';
import type { Ingredient, Recipe, RecipeIngredient, InstructionStep } from './types';

/** One thing to fix, and where to go to fix it. */
export interface TodoItem {
  /** `<check>:<subject>` — stable across renders, which is what dismissal keys on. */
  key: string;
  /** What it is: a recipe title, an ingredient name. */
  label: string;
  /** The specific gap, in a few words. */
  detail?: string;
  /** Where to fix it. */
  href: string;
}

export interface TodoGroup {
  id: string;
  /** The gap, named as a heading. */
  title: string;
  /** Why it is worth closing — one sentence, not a scolding. */
  blurb: string;
  /** Where the fix happens, for the "open" affordance. */
  items: TodoItem[];
  /** Items of this check that have been set aside. */
  dismissed: TodoItem[];
}

export interface TodoReport {
  groups: TodoGroup[];
  /** Open items across every check. */
  openCount: number;
  /** Items set aside across every check. */
  dismissedCount: number;
  recipeCount: number;
  ingredientCount: number;
}

/**
 * A single serving heavier than this is not a serving. Used to catch a recipe
 * whose `servings` is a placeholder — a whole pot of soup marked as one.
 *
 * It is deliberately far above any real portion. A generous plate is 500 g and
 * a shared tray divided correctly lands well under this, so what remains is
 * genuinely a counting mistake rather than a hearty appetite.
 */
const IMPLAUSIBLE_GRAMS_PER_SERVING = 1200;

/**
 * No single measure in a domestic recipe weighs this much. Flagging it catches
 * a unit typed wrong — 190 cups of sugar where 190 grams was meant — which is
 * invisible on the page but moves a recipe's nutrition by a factor of fifty.
 *
 * Set high on purpose. Five pounds of apples and three litres of water are real
 * amounts a real recipe asks for, and a check that flags them is a check that
 * gets ignored, so the bar sits above anything a kitchen actually measures out.
 */
const IMPLAUSIBLE_GRAMS_PER_MEASURE = 5000;

/**
 * Units that name a countable thing, and so could be given a gram weight.
 *
 * An allowlist rather than "everything the converter can't handle", because the
 * unit field is free text and holds plenty that is not a measure at all — "to
 * taste", "for topping", "amount", "part". Those state no quantity, so no
 * weight would make them weighable and they are no one's to-do.
 *
 * "Piece" is deliberately absent. It is what the importer writes when a recipe
 * gave no unit, so most of the rows carrying it are a pinch of salt recorded as
 * one piece of salt — a question for the recipe, not for the library.
 */
const COUNT_UNITS = new Set([
  'large', 'medium', 'small', 'half', 'dozen',
  'can', 'jar', 'tin', 'bottle', 'bag', 'box', 'package', 'packet', 'carton',
  'sheet', 'slice', 'strip', 'wedge', 'round', 'cube', 'block', 'bar', 'loaf',
  'clove', 'bunch', 'head', 'stalk', 'sprig', 'leaf', 'pod', 'ear', 'kernel',
  'stick', 'fillet', 'breast', 'thigh', 'link', 'rack', 'shank', 'scoop',
  'ball', 'knob', 'handful', 'drop', 'splash', 'squeeze', 'sachet',
]);

/** Units that mean a count of things rather than a weight or a volume. */
function isCountUnit(unit: string): boolean {
  const u = (unit || '').toLowerCase().trim();
  if (!u) return false;
  if (COUNT_UNITS.has(u)) return true;
  // Units are stored singular, but a recipe may well have typed the plural.
  if (u.endsWith('ves') && COUNT_UNITS.has(u.slice(0, -3) + 'f')) return true; // leaves
  if (u.endsWith('es') && COUNT_UNITS.has(u.slice(0, -2))) return true; // boxes
  if (u.endsWith('s') && COUNT_UNITS.has(u.slice(0, -1))) return true; // sprigs
  return false;
}

/** Section headers are stored as ingredient rows; they are not ingredients. */
function isSectionRow(row: RecipeIngredient): boolean {
  return !row.name || row.name.startsWith('---');
}

function norm(s: string): string {
  return (s || '').toLowerCase().trim();
}

/** The recipe page's matcher, repeated here so both read the library alike. */
function matchIngredient(
  row: RecipeIngredient,
  byId: Map<string, Ingredient>,
  byName: Map<string, Ingredient>
): Ingredient | undefined {
  if (row.ingredient_id) {
    const hit = byId.get(row.ingredient_id);
    if (hit) return hit;
  }
  return byName.get(norm(row.name));
}

/** "Baklava, Birria and 3 more" — enough to recognise without filling the line. */
function listNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

export function buildTodoReport(ownerId: string): TodoReport {
  const db = getDb();

  // Only the asker's own gaps. The ingredient library below is deliberately
  // NOT scoped: it is one shared library, and a missing weight in it is a
  // missing weight for everybody's nutrition.
  const recipes = (db.prepare('SELECT * FROM recipes WHERE owner_id = ?').all(ownerId) as Recipe[]).map(hydrateRecipe);
  const ingredients = (db.prepare('SELECT * FROM ingredients').all() as Ingredient[]).map(hydrateIngredient);
  const rows = db
    .prepare(
      `SELECT * FROM recipe_ingredients
        WHERE recipe_id IN (SELECT id FROM recipes WHERE owner_id = ?)
        ORDER BY recipe_id, order_index`
    )
    .all(ownerId) as RecipeIngredient[];
  const dismissed = new Set(
    (db.prepare('SELECT key FROM todo_dismissals').all() as { key: string }[]).map((r) => r.key)
  );

  const ingById = new Map(ingredients.map((i) => [i.id, i]));
  const ingByName = new Map<string, Ingredient>();
  for (const ing of ingredients) {
    ingByName.set(norm(ing.name), ing);
    for (const alias of ing.aliases || []) {
      if (!ingByName.has(norm(alias))) ingByName.set(norm(alias), ing);
    }
  }

  const rowsByRecipe = new Map<string, RecipeIngredient[]>();
  for (const row of rows) {
    const list = rowsByRecipe.get(row.recipe_id);
    if (list) list.push(row);
    else rowsByRecipe.set(row.recipe_id, [row]);
  }

  // Recipes in title order, so every list below reads alphabetically.
  const sorted = [...recipes].sort((a, b) => (a.title || '').localeCompare(b.title || ''));

  const photo: TodoItem[] = [];
  const servings: TodoItem[] = [];
  const quantity: TodoItem[] = [];
  const method: TodoItem[] = [];
  const timing: TodoItem[] = [];
  const cuisine: TodoItem[] = [];
  const description: TodoItem[] = [];
  const source: TodoItem[] = [];
  const unitless: TodoItem[] = [];

  // Ingredient names a recipe uses that the library has never heard of, and the
  // recipes each one appears in. Gathered across every recipe so the same name
  // is one item rather than one per recipe.
  const unlinked = new Map<string, { name: string; recipes: string[] }>();
  // A library ingredient measured by a count it has no weight for. The row
  // matches, so the recipe page shows the ingredient — but it adds nothing to
  // the total, which is why it reads as "matched but not measurable".
  const unweighed = new Map<string, { ing: Ingredient; units: Set<string> }>();

  for (const r of sorted) {
    const href = `/recipes/${r.id}`;
    const steps = (r.instructions as unknown as InstructionStep[]) || [];
    const ings = (rowsByRecipe.get(r.id) || []).filter((row) => !isSectionRow(row));

    if (!r.image_url || !r.image_url.trim()) {
      photo.push({ key: `photo:${r.id}`, label: r.title, href, detail: 'no photo' });
    }
    if (steps.length === 0) {
      method.push({ key: `method:${r.id}`, label: r.title, href, detail: 'no steps written' });
    }
    if (!r.description || !r.description.trim()) {
      description.push({ key: `description:${r.id}`, label: r.title, href, detail: 'no description' });
    }
    if (!r.total_time_minutes && !r.cook_time_minutes && !r.prep_time_minutes) {
      timing.push({ key: `timing:${r.id}`, label: r.title, href, detail: 'no times' });
    }
    if (!r.cuisine_type || !r.cuisine_type.trim()) {
      cuisine.push({ key: `cuisine:${r.id}`, label: r.title, href, detail: 'no cuisine' });
    }
    if (!r.source_id && !r.source_name) {
      source.push({ key: `source:${r.id}`, label: r.title, href, detail: 'no source' });
    }

    // Weigh the recipe once; three checks read off the same pass.
    let totalGrams = 0;
    let heaviest: { row: RecipeIngredient; grams: number } | null = null;

    for (const row of ings) {
      if (row.child_recipe_id) continue; // a sub-recipe, weighed through its own page
      const matched = matchIngredient(row, ingById, ingByName);

      if (!matched) {
        const key = norm(row.name);
        const entry = unlinked.get(key);
        if (entry) {
          if (!entry.recipes.includes(r.title)) entry.recipes.push(r.title);
        } else {
          unlinked.set(key, { name: row.name.trim(), recipes: [r.title] });
        }
        continue;
      }

      const grams = convertUnitToGrams(row.quantity, row.unit, matched);
      if (grams === null) {
        // A measure that cannot be weighed is one of two different problems.
        //
        // A named count — a can, a bag, two sheets — is the library's gap: the
        // recipe said something exact and nobody has recorded what one weighs.
        //
        // A bare number, or a number of "pieces", is the recipe's gap. "1 piece
        // salt" is a pinch nobody wrote down, and only the recipe can say what
        // was meant — a weight, a spoon, or genuinely one of something.
        //
        // Everything else — "to taste", "for topping", "amount", "part" —
        // states no quantity, so there is nothing to fix.
        const unit = norm(row.unit);
        if (isCountUnit(unit)) {
          const entry = unweighed.get(matched.id);
          if (entry) entry.units.add(unit);
          else unweighed.set(matched.id, { ing: matched, units: new Set([unit]) });
        } else if ((!unit || unit === 'piece' || unit === 'whole') && row.quantity > 0) {
          unitless.push({
            // Keyed on the recipe and the name, not the row id: some rows carry
            // no id at all, and a null one would make every such item the same
            // item — set one aside and they would all vanish together.
            key: `unitless:${r.id}:${norm(row.name)}`,
            label: r.title,
            href,
            detail: `${row.quantity}${unit ? ` ${unit}` : ''} ${row.name.toLowerCase()} — no amount to weigh`,
          });
        }
        continue;
      }

      totalGrams += grams;
      if (!heaviest || grams > heaviest.grams) heaviest = { row, grams };
    }

    if (heaviest && heaviest.grams > IMPLAUSIBLE_GRAMS_PER_MEASURE) {
      const row = heaviest.row;
      quantity.push({
        key: `quantity:${r.id}`, // one per recipe: only the heaviest is reported
        label: r.title,
        href,
        detail: `${row.quantity} ${row.unit || 'piece'} ${row.name.toLowerCase()} — ${Math.round(heaviest.grams / 1000)} kg`,
      });
    }

    const perServing = totalGrams / Math.max(1, r.servings || 1);
    if (totalGrams > 0 && perServing > IMPLAUSIBLE_GRAMS_PER_SERVING) {
      servings.push({
        key: `servings:${r.id}`,
        label: r.title,
        href,
        detail: `${r.servings || 1} ${r.servings === 1 ? 'serving' : 'servings'} of ${(perServing / 1000).toFixed(1)} kg each`,
      });
    }
  }

  const unlinkedItems: TodoItem[] = [...unlinked.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((u) => ({
      key: `unlinked:${norm(u.name)}`,
      label: u.name,
      href: '/ingredients',
      detail: listNames(u.recipes),
    }));

  const unweighedItems: TodoItem[] = [...unweighed.values()]
    .sort((a, b) => a.ing.name.localeCompare(b.ing.name))
    .map((u) => ({
      key: `weight:${u.ing.id}`,
      label: u.ing.name,
      href: '/ingredients',
      detail: `measured by the ${[...u.units].sort().join(', ')} — no weight for it`,
    }));

  const defs: Omit<TodoGroup, 'items' | 'dismissed'>[] = [
    {
      id: 'photo',
      title: 'Recipes without a photo',
      blurb: 'The shelf shows a card with nothing on it, and the dish is the part worth seeing.',
    },
    {
      id: 'servings',
      title: 'Servings that read low',
      blurb: `Each of these divides into portions over ${(IMPLAUSIBLE_GRAMS_PER_SERVING / 1000).toFixed(1)} kg, which usually means the servings field is still a placeholder. Every per-serving number on the page is divided by it.`,
    },
    {
      id: 'quantity',
      title: 'A measure that looks mistyped',
      blurb: `One amount over ${IMPLAUSIBLE_GRAMS_PER_MEASURE / 1000} kg — far heavier than a kitchen measures out, and usually a unit entered wrong rather than a quantity.`,
    },
    {
      id: 'unlinked',
      title: 'Ingredients not in the library',
      blurb: 'Written into a recipe but never catalogued, so they carry no nutrition and no flavour profile. Some are not food at all — set those aside.',
    },
    {
      id: 'weight',
      title: 'Ingredients with no weight for their unit',
      blurb: 'Catalogued, but measured by a can, a bag or a sheet with no gram weight recorded for one of them, so the recipe shows them and counts nothing.',
    },
    {
      id: 'unitless',
      title: 'Amounts with nothing to weigh',
      blurb: 'A bare number, or a number of pieces — a pinch of salt recorded as one piece of salt. The ingredient shows on the recipe and contributes nothing, because there is no amount in it to weigh.',
    },
    {
      id: 'method',
      title: 'Recipes with no method',
      blurb: 'The ingredients are there; the steps were never written down.',
    },
    {
      id: 'timing',
      title: 'Recipes with no times',
      blurb: 'Nothing to plan against — not prep, not cook, not total.',
    },
    {
      id: 'cuisine',
      title: 'Recipes with no cuisine',
      blurb: 'They fall out of every filter that goes by cuisine.',
    },
    {
      id: 'description',
      title: 'Recipes with no description',
      blurb: 'A line about what it is. The thinnest of these, and the easiest to leave.',
    },
    {
      id: 'source',
      title: 'Recipes with no source',
      blurb: 'Where it came from, or that it is yours — which decides whether it leads the shelf.',
    },
  ];

  const byId: Record<string, TodoItem[]> = {
    photo,
    servings,
    quantity,
    unlinked: unlinkedItems,
    weight: unweighedItems,
    unitless,
    method,
    timing,
    cuisine,
    description,
    source,
  };

  let openCount = 0;
  let dismissedCount = 0;
  const groups: TodoGroup[] = defs.map((def) => {
    const all = byId[def.id] || [];
    const open = all.filter((i) => !dismissed.has(i.key));
    const set = all.filter((i) => dismissed.has(i.key));
    openCount += open.length;
    dismissedCount += set.length;
    return { ...def, items: open, dismissed: set };
  });

  return {
    groups,
    openCount,
    dismissedCount,
    recipeCount: recipes.length,
    ingredientCount: ingredients.length,
  };
}

/** Set an item aside, or put it back. */
export function setTodoDismissed(key: string, isDismissed: boolean): void {
  const db = getDb();
  if (isDismissed) {
    db.prepare('INSERT OR IGNORE INTO todo_dismissals (key, created_at) VALUES (?, ?)').run(
      key,
      new Date().toISOString()
    );
  } else {
    db.prepare('DELETE FROM todo_dismissals WHERE key = ?').run(key);
  }
}
