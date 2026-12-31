import { DIET_CHIPS } from './types';
import type { DietTag } from './types';

/**
 * The people you cook for.
 *
 * A reply to an invitation says what somebody avoids *this time*. This says
 * what they avoid, full stop — written by the host, months before the dinner,
 * and still true at the next one. The two meet by name in `mergeKnown` below.
 *
 * Three kinds of fact, because they are not interchangeable:
 *
 *   `avoids`     the twelve-tag vocabulary. Structured, so the coverage check
 *                reads it without knowing this table exists.
 *   `allergies`  free text, and a hard no. Mushrooms are not one of the twelve
 *                tags and never will be, which is why this field exists at all.
 *   `dislikes`   free text, and a preference. Serving one is a shame; serving
 *                an allergy is an ambulance. The UI must never flatten them
 *                into one list.
 */

export interface Person {
  id: string;
  name: string;
  /** Diet chip ids, as tapped on an invitation. */
  avoids: string[];
  /** Never serve. Checked against the menu. */
  allergies: string[];
  /** Would rather not. Also checked, and reported more quietly. */
  dislikes: string[];
  /** What to cook for them — the combination that worked. */
  likes: string[];
  note: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** The row as SQLite holds it: the four lists are JSON in TEXT columns. */
export type PersonRow = Omit<Person, 'avoids' | 'allergies' | 'dislikes' | 'likes'> & {
  avoids: string | null;
  allergies: string | null;
  dislikes: string | null;
  likes: string | null;
};

/**
 * Somebody who has answered an invitation and is not yet in the book, offered
 * as a suggestion. Shaped here because the roster renders it; filled in by
 * suggestFromReplies in the store.
 */
export interface PersonSuggestion {
  name: string;
  avoids: string[];
  note: string | null;
  dinners: number;
}

/** What the host may write about a person. */
export interface PersonInput {
  name?: string;
  avoids?: string[];
  allergies?: string[];
  dislikes?: string[];
  likes?: string[];
  note?: string | null;
}

/* ── what a name knows ─────────────────────────────────────── */

/** Case- and space-insensitive key, so "Sarah  Chen" finds "sarah chen". */
export const nameKey = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function peopleByName(people: Person[]): Map<string, Person> {
  return new Map(people.map((p) => [nameKey(p.name), p]));
}

/**
 * The chip ids to check a reply against: what they declared, plus what you
 * already knew.
 *
 * A guest who ticks nothing has not said they can eat everything — they have
 * said nothing, and most people ticking a box on a phone leave something out.
 * So a standing restriction still counts. It can only ever add: nothing in the
 * book removes something a guest said about themselves.
 */
export function mergeKnown(declared: string[], person?: Person): string[] {
  if (!person) return declared;
  const out = [...declared];
  for (const a of person.avoids) if (!out.includes(a)) out.push(a);
  return out;
}

/* ── free text against a menu ──────────────────────────────── */

/**
 * The families where the shop word and the menu word are different words.
 *
 * A host types "mushrooms" and the recipe says "cremini" — matching the typed
 * word alone would pass a mushroom dish as safe for somebody allergic to
 * mushrooms, which is the exact failure this whole check exists to catch.
 *
 * Deliberately short. It covers the handful where the gap is wide and common,
 * not every ingredient: a missing family makes the check quieter, never wrong,
 * and the host still has the written line in front of them. Keyed by the
 * singular, since the lookup strips a trailing s.
 *
 * Note what is NOT here. Onion is not, because somebody avoiding onion often
 * eats leeks and guessing otherwise puts words in their mouth. "Olive" is
 * listed as `olives` and its varieties rather than the bare stem, so a dislike
 * of olives does not flag every dish cooked in olive oil.
 */
const FAMILIES: Record<string, string[]> = {
  mushroom: [
    'mushroom', 'cremini', 'crimini', 'baby bella', 'portobello', 'portabella',
    'shiitake', 'porcini', 'chanterelle', 'oyster mushroom', 'enoki', 'maitake',
    'morel', 'truffle', 'duxelles',
  ],
  cilantro: ['cilantro', 'coriander'],
  eggplant: ['eggplant', 'aubergine'],
  pork: ['pork', 'bacon', 'pancetta', 'prosciutto', 'guanciale', 'ham', 'lard', 'chorizo', 'speck', 'mortadella'],
  beef: ['beef', 'steak', 'brisket', 'chuck', 'oxtail', 'short rib', 'veal'],
  lamb: ['lamb', 'mutton'],
  offal: ['liver', 'kidney', 'tripe', 'sweetbread', 'heart', 'tongue', 'marrow'],
  olives: ['olives', 'kalamata', 'castelvetrano', 'picholine', 'nicoise', 'tapenade'],
  'blue cheese': ['blue cheese', 'gorgonzola', 'roquefort', 'stilton', 'cabrales'],
  'goat cheese': ['goat cheese', 'chevre', 'chèvre'],
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Everything one typed word should be looked for as. */
function termsFor(word: string): string[] {
  const w = word.trim().toLowerCase();
  if (!w) return [];
  // "mushrooms" and "olives" both have to find their family.
  const stem = w.replace(/(?:es|s)$/, '');
  return FAMILIES[w] ?? FAMILIES[stem] ?? [w];
}

/**
 * Does this word appear in any of these lines?
 *
 * The trailing `s?\b` rather than a bare `\b` is the same rule diet.ts follows:
 * without it "pine nut" does not match "Pine Nuts", because there is no word
 * boundary between the t and the s. Which is a quiet way to serve somebody the
 * thing they told you they cannot have.
 */
export function wordHits(word: string, lines: string[]): boolean {
  const terms = termsFor(word);
  if (terms.length === 0) return false;
  const re = new RegExp(`\\b(${terms.map(escape).join('|')})s?\\b`, 'i');
  return lines.some((l) => l && re.test(l));
}

export interface MenuFlag {
  person: string;
  word: string;
  kind: 'allergy' | 'dislike';
  dishTitle: string;
  /** False when the dish names no recipe, so the match is off its title alone
   *  and the absence of a match proves nothing. */
  checkedIngredients: boolean;
}

export interface CheckableDish {
  title: string;
  subtitle: string | null;
  /** Ingredient names of the recipe this dish is, where it is one of yours. */
  ingredients: string[];
  hasRecipe: boolean;
}

/**
 * Every written-down thing on the menu, per person.
 *
 * Reads the dish's recipe ingredients where there is a recipe and its printed
 * name where there isn't — so "Mushroom Toast" is caught either way, and a
 * bought dessert with no recipe behind it is caught only if it says so in its
 * name. `checkedIngredients` carries that difference out to the caller rather
 * than letting silence read as safety.
 */
export function menuFlags(
  dishes: CheckableDish[],
  people: { name: string; allergies: string[]; dislikes: string[] }[],
): MenuFlag[] {
  const flags: MenuFlag[] = [];
  for (const p of people) {
    const lists: [('allergy' | 'dislike'), string[]][] = [
      ['allergy', p.allergies],
      ['dislike', p.dislikes],
    ];
    for (const [kind, words] of lists) {
      for (const word of words) {
        for (const d of dishes) {
          const lines = [d.title, d.subtitle ?? '', ...d.ingredients];
          if (!wordHits(word, lines)) continue;
          flags.push({
            person: p.name,
            word,
            kind,
            dishTitle: d.title,
            checkedIngredients: d.hasRecipe,
          });
        }
      }
    }
  }
  return flags;
}

/** The chips written out, for a line the host reads. */
export function avoidLabels(avoids: string[]): string[] {
  return avoids.map((a) => DIET_CHIPS.find((c) => c.id === a)?.label ?? a);
}

/** Re-exported so a consumer of this module doesn't need two imports to turn a
 *  person's chips into the tags a dish is checked against. */
export type { DietTag };
