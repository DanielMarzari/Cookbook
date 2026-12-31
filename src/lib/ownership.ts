/**
 * Whose row is it.
 *
 * Before accounts there was one person, so nothing needed saying. These columns
 * say it. They are added by migration rather than by CREATE TABLE, because the
 * tables already exist and are full.
 *
 * Only the ROOT of each thing carries an owner. A recipe has one; its
 * ingredients, photos, drafts and tags do not, because they are reachable only
 * through the recipe and inherit its answer. Putting an owner on every child
 * row would be four more places for the answer to disagree with itself.
 *
 * This module takes `db` as an argument and never imports the user helpers,
 * so that db.ts can call it during connection setup without a cycle.
 */
import type Database from 'better-sqlite3';

type DB = Database.Database;

/** Every table whose rows belong to one account. */
export const OWNED_TABLES = [
  'recipes',
  'collections',
  'sources',
  'grocery_lists',
  'meal_plan',
  'cook_logs',
  'events',
  'people',
  'charcuterie_boards',
  'charcuterie_pantry',
  'ideas',
] as const;

function hasColumn(db: DB, table: string, column: string): boolean {
  try {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    return cols.some((c) => c.name === column);
  } catch {
    return false;
  }
}

function tableExists(db: DB, table: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table);
  return !!row;
}

/** Add owner_id wherever it is missing, and index it. Idempotent. */
export function ensureOwnerColumns(db: DB): void {
  for (const table of OWNED_TABLES) {
    if (!tableExists(db, table)) continue;
    if (!hasColumn(db, table, 'owner_id')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN owner_id TEXT`);
    }
    db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_owner ON ${table}(owner_id)`);
  }
}

/**
 * Hand every unclaimed row to the owner.
 *
 * Everything in the database predates accounts, so it is all the owner's by
 * definition. This runs on connection open and again whenever an owner account
 * is first created — the owner may not exist yet the first time a deployed
 * process opens the database, and rows written before the answer was knowable
 * would otherwise stay stateless forever.
 *
 * It only ever fills in a NULL. A row that already belongs to somebody is never
 * reassigned, so running it twice -- or a hundred times -- changes nothing.
 */
export function adoptUnownedRows(db: DB, ownerId?: string): number {
  let owner = ownerId;

  if (!owner) {
    if (!tableExists(db, 'users')) return 0;
    const row = db
      .prepare("SELECT id FROM users WHERE role = 'owner' ORDER BY created_at LIMIT 1")
      .get() as { id: string } | undefined;
    owner = row?.id;
  }
  if (!owner) return 0;

  let claimed = 0;
  const run = db.transaction(() => {
    for (const table of OWNED_TABLES) {
      if (!tableExists(db, table) || !hasColumn(db, table, 'owner_id')) continue;
      const result = db.prepare(`UPDATE ${table} SET owner_id = ? WHERE owner_id IS NULL`).run(owner);
      claimed += result.changes;
    }
  });
  run();

  return claimed;
}

/**
 * The source list is shared vocabulary, not private property.
 *
 * A source ("Gram", "Tasting History") is the name a recipe is attributed to.
 * When a family recipe is copied into another account it keeps its attribution,
 * which means that account has to be able to READ a source it does not own.
 * Sources therefore carry an owner for bookkeeping but are not filtered by it;
 * the owner-only gate on /sources is what stops anyone else editing the list.
 *
 * Named here rather than left as an absence, so the next person to wonder why
 * sources are missing from a filter finds the answer instead of the gap.
 */
export const UNFILTERED_BUT_OWNED = ['sources'] as const;
