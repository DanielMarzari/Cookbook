/**
 * A recipe can come from more than one tradition.
 *
 * Fusion is not a cuisine of its own — "Italian and Chinese" says far more than
 * "Fusion" does — so a recipe simply names every tradition it draws on, and two
 * or more of them is what makes it fusion.
 *
 * Storage stays one TEXT column (recipes.cuisine_type) so nothing that copies,
 * shares or prints a recipe has to change: the members are joined with ", ".
 * A single cuisine is stored exactly as it always was.
 */

/** Stored form: "Italian, Middle Eastern". */
export const CUISINE_SEPARATOR = ', ';

/**
 * The members of a stored cuisine value. Tolerant of the ways people write a
 * fusion by hand ("Italian + Chinese", "Italian / Chinese", "Italian × Chinese",
 * "Italian & Chinese"), case-insensitively de-duplicated, "Other" dropped.
 */
export function splitCuisines(value: string | null | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value.split(/\s*(?:,|\+|\/|×|&|\bx\b)\s*/i)) {
    const c = raw.replace(/\s+/g, ' ').trim();
    if (!c || /^other$/i.test(c)) continue;
    const k = c.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

/** The stored form of a list of cuisines. Empty list → empty string. */
export function joinCuisines(list: string[]): string {
  return splitCuisines(list.join(CUISINE_SEPARATOR)).join(CUISINE_SEPARATOR);
}

/** Two or more traditions. */
export function isFusion(value: string | null | undefined): boolean {
  return splitCuisines(value).length > 1;
}

/**
 * How a cuisine value reads on a page: "Italian", or "Italian + Chinese" for a
 * fusion. Falls back to `empty` when there is none.
 */
export function cuisineLabel(value: string | null | undefined, empty = ''): string {
  const list = splitCuisines(value);
  return list.length ? list.join(' + ') : empty;
}

/**
 * Traditions worth offering beyond the ones a cookbook already has — the
 * broad regions people reach for when describing a fusion ("Middle Eastern",
 * "Southeast Asian") alongside the national kitchens.
 */
export const CUISINE_SUGGESTIONS = [
  'African', 'American', 'Brazilian', 'British', 'Cajun', 'Caribbean',
  'Chinese', 'Eastern European', 'Ethiopian', 'Filipino', 'French', 'Georgian',
  'German', 'Greek', 'Hawaiian', 'Indian', 'Indonesian', 'Irish', 'Italian',
  'Japanese', 'Jewish', 'Korean', 'Latin American', 'Lebanese', 'Levantine',
  'Malaysian', 'Mediterranean', 'Mexican', 'Middle Eastern', 'Moroccan',
  'Nordic', 'North African', 'Persian', 'Peruvian', 'Polish', 'Portuguese',
  'Russian', 'Scandinavian', 'Southeast Asian', 'Southern', 'Spanish',
  'Sri Lankan', 'Szechuan', 'Taiwanese', 'Tex-Mex', 'Thai', 'Turkish',
  'Ukrainian', 'Vietnamese', 'West African',
];

/** Does this stored value include `cuisine` as one of its members? */
export function hasCuisine(value: string | null | undefined, cuisine: string): boolean {
  const k = cuisine.trim().toLowerCase();
  return splitCuisines(value).some((c) => c.toLowerCase() === k);
}

/** The filter value that means "any recipe with two or more cuisines". */
export const FUSION_FILTER = 'fusion';

/**
 * SQL that matches recipes having `?` as one of their cuisines. Works on the
 * stored ", "-joined form by padding it with commas: ",italian,chinese,".
 */
export const CUISINE_MEMBER_SQL =
  "(',' || REPLACE(LOWER(COALESCE(cuisine_type, '')), ', ', ',') || ',') LIKE ('%,' || LOWER(?) || ',%')";

/** SQL that matches fusion recipes (more than one cuisine). */
export const CUISINE_FUSION_SQL = "COALESCE(cuisine_type, '') LIKE '%,%'";
