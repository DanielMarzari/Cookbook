import Database from 'better-sqlite3';
import path from 'path';
import { SCHEMA_SQL } from './schema';
import { CHARCUTERIE_SCHEMA_SQL } from './charcuterie/schema';
import { EVENTS_SCHEMA_SQL, PEOPLE_SCHEMA_SQL } from './events/schema';
import { IDEAS_SCHEMA_SQL } from './ideas/schema';
import { purgeExpiredArchives } from './archive';
import { adoptUnownedRows, ensureOwnerColumns } from './ownership';

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), 'cookbook.db');
let db: Database.Database | null = null;

/** Add a column to an existing table if it isn't already present. */
/**
 * Signature used to be a status, which forced a choice it had no business
 * forcing: marking a dish as your best meant it could no longer be in testing.
 * Rows that picked it keep the mark and fall back to approved, which is what
 * calling something your signature implied anyway.
 */
function migrateSignatureStatus(db: Database.Database): void {
  const stranded = db.prepare("SELECT COUNT(*) AS n FROM recipes WHERE status = 'signature'").get() as { n: number };
  if (!stranded.n) return;
  db.prepare("UPDATE recipes SET is_signature = 1, status = 'approved' WHERE status = 'signature'").run();
}

/** Returns true only on the run that actually adds the column, so a caller can
 *  seed it from what the old schema implied without re-running ever after. */
function ensureColumn(db: Database.Database, table: string, column: string, type: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (cols.some((c) => c.name === column)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  return true;
}

/**
 * Sections used to be faked as ingredient rows literally named "--- Filling ---",
 * which meant every consumer had to recognise and skip them. Promote them to a
 * real `section` column: each sentinel names the section its following rows
 * belong to, then the sentinel row itself goes away.
 *
 * Runs once — a recipe with any section already set is left alone — so it's safe
 * to call on every boot. "---OR---" is a different marker (alternative
 * ingredients) and is deliberately left untouched.
 */
function migrateSectionSentinels(db: Database.Database): void {
  const recipeIds = db.prepare(
    `SELECT DISTINCT recipe_id FROM recipe_ingredients
     WHERE name LIKE '---%---' AND name <> '---OR---'`
  ).all() as { recipe_id: string }[];
  if (recipeIds.length === 0) return;

  const rowsFor = db.prepare('SELECT id, name, section FROM recipe_ingredients WHERE recipe_id = ? ORDER BY order_index');
  const setSection = db.prepare('UPDATE recipe_ingredients SET section = ? WHERE id = ?');
  const dropRow = db.prepare('DELETE FROM recipe_ingredients WHERE id = ?');

  const migrate = db.transaction(() => {
    for (const { recipe_id } of recipeIds) {
      const rows = rowsFor.all(recipe_id) as { id: string; name: string; section: string | null }[];
      if (rows.some((r) => r.section)) continue; // already migrated
      let current: string | null = null;
      for (const row of rows) {
        const isSentinel = row.name?.startsWith('---') && row.name?.endsWith('---') && row.name !== '---OR---';
        if (isSentinel) {
          current = row.name.replace(/^-+\s*/, '').replace(/\s*-+$/, '').trim() || null;
          dropRow.run(row.id);
        } else if (current) {
          setSection.run(current, row.id);
        }
      }
    }
  });
  migrate();
}

/**
 * `is_mine` splits the shelf from the library, but every pre-existing recipe has
 * it unset — and an unset flag would empty the home page. Infer it once from
 * provenance: anything imported from a URL or a PDF came from somewhere else,
 * everything else is treated as yours. It's a guess, deliberately a generous one,
 * and a single toggle per recipe corrects it.
 */
function backfillIsMine(db: Database.Database): void {
  const unset = (db.prepare('SELECT COUNT(*) AS c FROM recipes WHERE is_mine IS NULL').get() as { c: number }).c;
  if (unset === 0) return;
  db.prepare(
    `UPDATE recipes SET is_mine = CASE
       WHEN source_type IN ('url', 'pdf', 'image') THEN 0
       WHEN source_url IS NOT NULL AND source_url <> '' THEN 0
       ELSE 1 END
     WHERE is_mine IS NULL`
  ).run();
}

/**
 * Turn the free-text `source_name` values into real source rows and link each
 * recipe to one. Runs once; a database that already has sources is left alone.
 *
 * Deliberately does NOT merge near-duplicates ("Tasting History" vs "Tasting
 * History (Cookbook)") — they might be a channel and a book, and guessing wrong
 * would quietly destroy a real distinction. They arrive as separate sources and
 * can be merged by hand.
 *
 * `featured` is seeded from the is_mine guess so the home shelf keeps working.
 */
function migrateSources(db: Database.Database): void {
  const existing = (db.prepare('SELECT COUNT(*) AS c FROM sources').get() as { c: number }).c;
  if (existing > 0) return;

  const names = db.prepare(
    `SELECT TRIM(source_name) AS name,
            SUM(CASE WHEN is_mine = 1 THEN 1 ELSE 0 END) AS mine
     FROM recipes WHERE source_name IS NOT NULL AND TRIM(source_name) <> ''
     GROUP BY TRIM(source_name) COLLATE NOCASE`
  ).all() as { name: string; mine: number }[];

  const now = new Date().toISOString();
  const insert = db.prepare('INSERT OR IGNORE INTO sources (id, name, kind, featured, created_at) VALUES (?, ?, ?, ?, ?)');
  const link = db.prepare('UPDATE recipes SET source_id = ? WHERE TRIM(source_name) = ? COLLATE NOCASE');

  db.transaction(() => {
    for (const { name, mine } of names) {
      const id = `src_${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
      // a source whose recipes were mostly counted as "mine" leads the shelf
      insert.run(id, name, guessKind(name), mine > 0 ? 1 : 0, now);
      link.run(id, name);
    }
    // Recipes with no source at all become your own work.
    const ownId = 'src_my-own';
    insert.run(ownId, 'My own', 'family', 1, now);
    db.prepare("UPDATE recipes SET source_id = ? WHERE source_id IS NULL").run(ownId);
  })();
}

/** A first guess at what kind of thing a source is, from its name. */
function guessKind(name: string): string {
  const n = name.toLowerCase();
  if (/family|my own|grandma|mum|mom|nonna/.test(n)) return 'family';
  if (/\.(com|org|net)$|instagram|youtube|tiktok|reddit/.test(n)) return 'platform';
  if (/cookbook|magazine|times|kitchen|learning/.test(n)) return 'publication';
  return 'person';
}

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    // Idempotent: creates tables/indexes on a fresh DB, no-ops on an existing one.
    db.exec(SCHEMA_SQL);
    // Charcuterie section — kept in its own file so it drops in as a unit.
    db.exec(CHARCUTERIE_SCHEMA_SQL);
    // Dinners: the invitation, the guest list and the printed card.
    db.exec(EVENTS_SCHEMA_SQL);
    // The people you cook for, as opposed to the people who answered one
    // invitation. Outlives every dinner, so it is its own table.
    db.exec(PEOPLE_SCHEMA_SQL);
    ensureColumn(db, 'events', 'allow_plus_ones', 'INTEGER NOT NULL DEFAULT 1');
    ensureColumn(db, 'events', 'ask_dietary', 'INTEGER NOT NULL DEFAULT 1');
    ensureColumn(db, 'events', 'seating', 'INTEGER NOT NULL DEFAULT 0');
    // A card that isn't for a night out doesn't want a date on it — a box of
    // baklava has no sitting. The day is still stored (the dinners list sorts
    // by it); this only says whether it prints.
    ensureColumn(db, 'events', 'show_date', 'INTEGER NOT NULL DEFAULT 1');
    ensureColumn(db, 'event_dishes', 'shape', 'TEXT');
    // The double rule used to be welded to the "framed" paper. Now that it is
    // its own axis, anyone who had chosen that paper keeps the rule they had.
    if (ensureColumn(db, 'events', 'frame', "TEXT NOT NULL DEFAULT 'none'")) {
      db.exec("UPDATE events SET frame = 'double' WHERE stock = 'framed'");
    }
    // The want-to-try board.
    db.exec(IDEAS_SCHEMA_SQL);
    // Add columns introduced after a table already existed. CREATE TABLE
    // IF NOT EXISTS won't alter an existing table, so migrate explicitly.
    ensureColumn(db, 'recipes', 'image_position', 'TEXT');
    ensureColumn(db, 'cook_logs', 'adjustments', 'TEXT');
    ensureColumn(db, 'recipes', 'is_signature', 'INTEGER DEFAULT 0');
    migrateSignatureStatus(db);
    ensureColumn(db, 'recipes', 'image_zoom', 'REAL');
    ensureColumn(db, 'recipes', 'notes', 'TEXT');
    // What one of a countable unit weighs ({"piece":50,"stick":113}). Without it
    // an egg at "piece" converts to no weight at all and silently adds nothing
    // to the recipe's nutrition.
    ensureColumn(db, 'ingredients', 'unit_grams', 'TEXT');
    // What a US cup of this weighs. A cup of flour is 125 g and a cup of puffed
    // cereal 28 g, so treating every volume as water badly overstates both.
    ensureColumn(db, 'ingredients', 'cup_grams', 'REAL');
    ensureColumn(db, 'recipe_ingredients', 'section', 'TEXT');
    ensureColumn(db, 'recipe_ingredients', 'child_recipe_id', 'TEXT');
    ensureColumn(db, 'recipes', 'yield_quantity', 'REAL');
    ensureColumn(db, 'recipes', 'yield_unit', 'TEXT');
    ensureColumn(db, 'recipes', 'parent_recipe_id', 'TEXT');
    ensureColumn(db, 'recipes', 'variation_of_label', 'TEXT');
    ensureColumn(db, 'recipes', 'meal_type', 'TEXT');
    // What kind of cooking it is — baking, sweets, mains — independent of cuisine.
    ensureColumn(db, 'recipes', 'craft', 'TEXT');
    // What this dish is called on a printed menu, as opposed to in the kitchen.
    ensureColumn(db, 'recipes', 'menu_name', 'TEXT');
    ensureColumn(db, 'recipes', 'is_mine', 'INTEGER');
    ensureColumn(db, 'recipes', 'source_id', 'TEXT');
    // The read-only share link, minted on demand and revocable. Indexed because
    // the public page looks a recipe up by it on every visit.
    ensureColumn(db, 'recipes', 'share_token', 'TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_recipes_share_token ON recipes(share_token)');
    migrateSectionSentinels(db);
    backfillIsMine(db);
    migrateSources(db);
    // Let yesterday's undo buffer go, so the table can't grow unbounded.
    purgeExpiredArchives(db);
    ensureColumn(db, 'books', 'cover', 'TEXT');
    // Backfill the FTS index the first time it's created against an existing DB
    // (the triggers only cover rows written after the virtual table exists).
    // Whose row is it. Added last, so every table it names already exists --
    // including the charcuterie, dinners and ideas tables, which come from
    // their own schema files above.
    // The recipe this one was copied from, whichever direction it travelled:
    // on a copy received through a share it names the original; on a version
    // sent back it names the copy the version was made from. Always "the
    // recipe this one was made from".
    // Tokens minted before this moment stop resolving, so changing a password
    // signs out everywhere else. Null until somebody changes one.
    ensureColumn(db, 'users', 'sessions_valid_from', 'TEXT');
    ensureColumn(db, 'recipes', 'origin_recipe_id', 'TEXT');
    // Who sent this version. Stored rather than derived through
    // origin_recipe_id so hiding somebody's contributions is a plain column
    // test instead of a join on every recipe query.
    if (ensureColumn(db, 'recipes', 'contributed_by', 'TEXT')) {
      // Branches that arrived before the column existed still know where they
      // came from, so fill it in from the recipe each was made out of.
      db.exec(`
        UPDATE recipes SET contributed_by = (
          SELECT src.owner_id FROM recipes src WHERE src.id = recipes.origin_recipe_id
        )
        WHERE parent_recipe_id IS NOT NULL
          AND origin_recipe_id IS NOT NULL
          AND contributed_by IS NULL
      `);
    }
    db.exec('CREATE INDEX IF NOT EXISTS idx_recipes_contributed ON recipes(contributed_by)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_recipes_origin ON recipes(origin_recipe_id)');
    ensureColumn(db, 'recipe_archive', 'owner_id', 'TEXT');
    ensureOwnerColumns(db);
    // Everything written before accounts existed belongs to the owner. Fills
    // NULLs only; it never takes a row away from whoever already holds it.
    adoptUnownedRows(db);
    const ftsCount = (db.prepare('SELECT count(*) AS c FROM recipes_fts').get() as { c: number }).c;
    const recipeCount = (db.prepare('SELECT count(*) AS c FROM recipes').get() as { c: number }).c;
    if (ftsCount === 0 && recipeCount > 0) {
      db.exec('INSERT INTO recipes_fts(recipe_id, title, description) SELECT id, title, description FROM recipes');
    }
  }
  return db;
}

/**
 * Hydrate a raw technique row: parse the JSON-serialized `image_urls`, `tips`,
 * and `related_techniques` columns into arrays. Without this the API returns
 * them as strings and clients see characters instead of array items.
 */
export function hydrateTechnique<T extends object | null | undefined>(row: T): T {
  if (!row) return row;
  const r = row as Record<string, unknown>;
  for (const key of ['image_urls', 'tips', 'related_techniques']) {
    if (typeof r[key] === 'string') {
      try {
        r[key] = JSON.parse(r[key] as string);
      } catch {
        r[key] = [];
      }
    } else if (r[key] == null) {
      r[key] = [];
    }
  }
  return row;
}

/**
 * Turn a free-text search box value into a safe FTS5 MATCH expression.
 * Strips punctuation that FTS5 treats as operators, makes each token a prefix
 * match, and ANDs them together. Returns null when nothing searchable remains
 * (caller should then skip the FTS filter).
 */
export function toFtsQuery(search: string): string | null {
  const tokens = search
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `${t}*`).join(' ');
}

/**
 * Hydrate a raw ingredient row: parse JSON-serialized `aliases` (string[]) and
 * `custom_nutrition` (object) columns. The write side stores these as JSON
 * strings, so reads must parse them back or clients receive strings instead of
 * arrays/objects. Defensive against null, empty, or already-parsed values.
 */
export function hydrateIngredient<T extends object | null | undefined>(row: T): T {
  if (!row) return row;
  const r = row as Record<string, unknown>;
  if (typeof r.aliases === 'string') {
    try {
      r.aliases = JSON.parse(r.aliases);
    } catch {
      r.aliases = [];
    }
  } else if (r.aliases == null) {
    r.aliases = [];
  }
  if (typeof r.unit_grams === 'string') {
    try {
      r.unit_grams = JSON.parse(r.unit_grams);
    } catch {
      r.unit_grams = null;
    }
  }
  if (typeof r.custom_nutrition === 'string') {
    try {
      r.custom_nutrition = JSON.parse(r.custom_nutrition);
    } catch {
      r.custom_nutrition = null;
    }
  }
  return row;
}

/**
 * Hydrate a raw recipe row from SQLite: parse JSON-serialized columns into objects.
 * `instructions` is stored as a JSON string (see POST/PUT in /api/recipes); callers
 * expect an array. Defensive against null, empty, or already-parsed values.
 */
export function hydrateRecipe<T extends { instructions?: unknown } | null | undefined>(row: T): T {
  if (!row) return row;
  const r = row as { instructions?: unknown };
  if (typeof r.instructions === 'string') {
    try {
      r.instructions = JSON.parse(r.instructions);
    } catch {
      r.instructions = [];
    }
  } else if (r.instructions == null) {
    r.instructions = [];
  }
  return row;
}
