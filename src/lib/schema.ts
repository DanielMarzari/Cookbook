/**
 * Canonical database schema for Cookbook (SQLite / better-sqlite3).
 *
 * This is the single source of truth for the DB structure. `getDb()` runs it
 * on every connection open, so a fresh install auto-creates all tables and a
 * running production DB just gains any missing indexes. Every statement is
 * `IF NOT EXISTS`, so applying it is idempotent and never touches existing rows.
 *
 * A human-readable copy lives in `scripts/schema.sql` (kept in sync by hand).
 */
export const SCHEMA_SQL = `
-- Who may sign in. There is one owner (the library's keeper) and any number of
-- members invited by link. Role is carried in the signed session cookie rather
-- than looked up per request, because the proxy runs on the edge runtime and
-- cannot open SQLite -- the trade is that deleting an account does not
-- invalidate a cookie it already issued until that cookie expires.
--
-- username is stored already-normalised (lowercased, inner whitespace
-- collapsed), so a plain unique index is the whole of the uniqueness rule and
-- "D Marzari" cannot be registered twice in different clothes. display_name
-- keeps the capitals.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,   -- scrypt$<salt hex>$<hash hex>
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'member',   -- owner | member
  created_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);

-- An invitation to make an account. There is no public sign-up page on purpose:
-- a row here is the only way a second account comes into being, so the door is
-- shut unless the owner has opened it for one named person.
--
-- A token is spent the moment it is accepted (accepted_at), which is what makes
-- it an invitation to one person rather than a password that spreads.
CREATE TABLE IF NOT EXISTS invites (
  token TEXT PRIMARY KEY,
  label TEXT,                    -- who it was meant for, for the owner's own eyes
  role TEXT NOT NULL DEFAULT 'member',
  created_by TEXT,
  created_at TEXT,
  expires_at TEXT,
  accepted_at TEXT,
  accepted_by TEXT
);

-- A cookbook or a source handed to somebody else.
--
-- Unlike an invitation, this is NOT spent on use: a share stays open so the
-- same link can be reopened later and pick up recipes added since. It is the
-- owner pulling it (revoked_at) that closes it.
--
-- What crosses is a COPY. The recipes that land in the other account are their
-- own rows, theirs to change, and nothing that happens to them afterwards
-- reaches back here on its own.
-- Who took a share, so it can keep giving.
--
-- A share is a standing arrangement, not a one-off handover: recipes added to
-- a shared cookbook afterwards reach everyone who took it, without anybody
-- having to open the link a second time. This table is what remembers who
-- "everyone" is. Revoking the share stops the flow and leaves what already
-- arrived alone.
CREATE TABLE IF NOT EXISTS share_acceptances (
  token TEXT NOT NULL,
  user_id TEXT NOT NULL,
  accepted_at TEXT,
  last_synced_at TEXT,
  PRIMARY KEY (token, user_id)
);
CREATE INDEX IF NOT EXISTS idx_share_acceptances_user ON share_acceptances(user_id);

-- A recipe sent privately to one person. Unlike the public /r/ link, the page
-- sits behind sign-in, the first account to add the recipe claims it (nobody
-- else can use it after that; viewing claims nothing), and it closes 24 hours
-- after it was made, claimed or not.
CREATE TABLE IF NOT EXISTS recipe_invites (
  token TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  claimed_by TEXT,
  claimed_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_recipe_invites_recipe ON recipe_invites(recipe_id);

-- Whose contributions the viewer has chosen not to look at.
--
-- A row here hides, site-wide for one person, every recipe another person
-- sent them. It is a view setting and nothing else: the recipes stay exactly
-- where they are, and clearing the row brings them straight back. Keyed by
-- viewer as well as contributor, so this stays correct if more than one
-- person is ever on the receiving end of a send.
CREATE TABLE IF NOT EXISTS hidden_contributors (
  viewer_id TEXT NOT NULL,
  contributor_id TEXT NOT NULL,
  hidden_at TEXT,
  PRIMARY KEY (viewer_id, contributor_id)
);

CREATE TABLE IF NOT EXISTS shares (
  token TEXT PRIMARY KEY,
  kind TEXT NOT NULL,            -- collection | source
  subject_id TEXT NOT NULL,      -- which cookbook, or which source
  created_by TEXT,
  created_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_shares_subject ON shares(kind, subject_id);

CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  title TEXT,
  description TEXT,
  image_url TEXT,
  cuisine_type TEXT,
  origin TEXT,
  difficulty TEXT,
  prep_time_minutes INTEGER,
  cook_time_minutes INTEGER,
  total_time_minutes INTEGER,
  servings INTEGER,
  instructions TEXT,
  source_url TEXT,
  source_type TEXT,
  is_favorite BOOLEAN,
  created_at TEXT,
  updated_at TEXT,
  source_name TEXT,
  source_author TEXT,
  status TEXT,
  image_rotation REAL,
  image_position TEXT,
  image_zoom REAL,
  notes TEXT,
  yield_quantity REAL,
  yield_unit TEXT,
  parent_recipe_id TEXT,
  variation_of_label TEXT,
  meal_type TEXT,
  source_id TEXT,
  -- 1 = a recipe of mine, 0 = collected from elsewhere. The home shelf shows
  -- mine; everything else still lives in collections and search.
  is_mine INTEGER
);

-- Where a recipe came from, as a controlled list rather than free text. Source
-- names were previously typed per-recipe, which produced "Tasting History" and
-- "Tasting History (Cookbook)" as separate things. A source is created once and
-- assigned; the featured flag decides whether its recipes appear on the home
-- shelf, so your own recipes lead and collected ones stay in the library.
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT,          -- family | person | publication | platform | restaurant
  featured INTEGER,   -- 1 = its recipes appear on the home shelf
  created_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sources_name ON sources(name COLLATE NOCASE);

-- A 24-hour undo buffer. Anything destructive snapshots the affected recipe here
-- first, so a mistaken delete/promote/commit can be put back. Rows expire on
-- their own; this is a safety net, not history.
CREATE TABLE IF NOT EXISTS recipe_archive (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id TEXT,
  title TEXT,
  reason TEXT,
  payload TEXT,
  created_at TEXT,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_recipe_archive_expires ON recipe_archive(expires_at);

-- Uncommitted edits to a recipe. Editing stages changes here instead of writing
-- straight through, so a change can either be committed back to the recipe or
-- branched off into a variation. One draft per recipe — it's a workbench, not a
-- history.
CREATE TABLE IF NOT EXISTS recipe_drafts (
  recipe_id TEXT PRIMARY KEY,
  payload TEXT,
  created_at TEXT,
  updated_at TEXT,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id)
);

CREATE TABLE IF NOT EXISTS ingredients (
  id TEXT PRIMARY KEY,
  name TEXT,
  brand TEXT,
  category TEXT,
  calories_per_100g REAL,
  protein_per_100g REAL,
  carbs_per_100g REAL,
  fat_per_100g REAL,
  fiber_per_100g REAL,
  sugar_per_100g REAL,
  sodium_per_100g REAL,
  custom_nutrition TEXT,
  image_url TEXT,
  barcode TEXT,
  fdc_id TEXT,
  is_custom BOOLEAN,
  created_at TEXT,
  updated_at TEXT,
  aliases TEXT,
  unit_grams TEXT,
  cup_grams REAL
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id TEXT PRIMARY KEY,
  recipe_id TEXT,
  ingredient_id TEXT,
  name TEXT,
  quantity REAL,
  unit TEXT,
  notes TEXT,
  order_index INTEGER,
  section TEXT,
  child_recipe_id TEXT,
  custom_calories REAL,
  custom_protein REAL,
  custom_carbs REAL,
  custom_fat REAL,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id),
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT,
  type TEXT,
  color TEXT
);

CREATE TABLE IF NOT EXISTS recipe_tags (
  recipe_id TEXT,
  tag_id TEXT,
  auto_generated BOOLEAN,
  PRIMARY KEY (recipe_id, tag_id),
  FOREIGN KEY (recipe_id) REFERENCES recipes(id),
  FOREIGN KEY (tag_id) REFERENCES tags(id)
);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  name TEXT,
  description TEXT,
  image_url TEXT,
  color TEXT,
  created_at TEXT,
  updated_at TEXT,
  subtitle TEXT,
  cover_image_url TEXT,
  auto_filter_field TEXT,
  auto_filter_value TEXT
);

CREATE TABLE IF NOT EXISTS collection_recipes (
  collection_id TEXT,
  recipe_id TEXT,
  added_at TEXT,
  PRIMARY KEY (collection_id, recipe_id),
  FOREIGN KEY (collection_id) REFERENCES collections(id),
  FOREIGN KEY (recipe_id) REFERENCES recipes(id)
);

CREATE TABLE IF NOT EXISTS grocery_lists (
  id TEXT PRIMARY KEY,
  name TEXT,
  created_at TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS grocery_list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT,
  ingredient_id TEXT,
  recipe_id TEXT,
  name TEXT,
  quantity REAL,
  unit TEXT,
  checked BOOLEAN,
  category TEXT,
  created_at TEXT,
  FOREIGN KEY (list_id) REFERENCES grocery_lists(id)
);

CREATE TABLE IF NOT EXISTS techniques (
  id TEXT PRIMARY KEY,
  name TEXT,
  slug TEXT,
  category TEXT,
  difficulty TEXT,
  description TEXT,
  content TEXT,
  image_urls TEXT,
  video_url TEXT,
  tips TEXT,
  related_techniques TEXT,
  created_at TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS user_technique_skills (
  id TEXT PRIMARY KEY,
  technique_id TEXT,
  skill_level TEXT,
  notes TEXT,
  updated_at TEXT,
  FOREIGN KEY (technique_id) REFERENCES techniques(id)
);

-- A cooking journal entry: when you made a recipe, how it went (1-5), notes,
-- and an optional result photo (stored as a data URL — see /api/cook-logs).
CREATE TABLE IF NOT EXISTS cook_logs (
  id TEXT PRIMARY KEY,
  recipe_id TEXT,
  cooked_at TEXT,
  rating INTEGER,
  notes TEXT,
  photo_url TEXT,
  -- What you'd change next time, as JSON: [{name, unit, was, used}]. Kept on
  -- the log rather than on the recipe, so trying something is not the same as
  -- deciding it.
  adjustments TEXT,
  created_at TEXT,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id)
);

-- Meal planner: a recipe assigned to a date + meal slot.
CREATE TABLE IF NOT EXISTS meal_plan (
  id TEXT PRIMARY KEY,
  date TEXT,
  meal_type TEXT,
  recipe_id TEXT,
  created_at TEXT,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id)
);

-- Extra photos for a recipe's gallery (the main/cover image stays on recipes).
-- Kept in a separate table so the recipes list payload isn't bloated by
-- inline data-URL photos.
CREATE TABLE IF NOT EXISTS recipe_photos (
  id TEXT PRIMARY KEY,
  recipe_id TEXT,
  url TEXT,
  sort_order INTEGER,
  created_at TEXT,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id)
);

-- Indexes for foreign keys and common filter/sort columns. SQLite only
-- auto-indexes primary keys, so joins and lookups below would otherwise scan.
CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe ON recipe_ingredients(recipe_id);
CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_ingredient ON recipe_ingredients(ingredient_id);
CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_name ON recipe_ingredients(name);
CREATE INDEX IF NOT EXISTS idx_recipe_tags_tag ON recipe_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_collection_recipes_recipe ON collection_recipes(recipe_id);
CREATE INDEX IF NOT EXISTS idx_grocery_list_items_list ON grocery_list_items(list_id);
CREATE INDEX IF NOT EXISTS idx_user_technique_skills_technique ON user_technique_skills(technique_id);
CREATE INDEX IF NOT EXISTS idx_ingredients_name ON ingredients(name);
CREATE INDEX IF NOT EXISTS idx_recipes_cuisine ON recipes(cuisine_type);
CREATE INDEX IF NOT EXISTS idx_recipes_status ON recipes(status);
CREATE INDEX IF NOT EXISTS idx_recipes_created ON recipes(created_at);
CREATE INDEX IF NOT EXISTS idx_techniques_slug ON techniques(slug);
CREATE INDEX IF NOT EXISTS idx_cook_logs_recipe ON cook_logs(recipe_id);
CREATE INDEX IF NOT EXISTS idx_meal_plan_date ON meal_plan(date);
CREATE INDEX IF NOT EXISTS idx_recipe_photos_recipe ON recipe_photos(recipe_id);

-- Full-text search over recipe title + description. Self-contained FTS5 table
-- (stores its own copy) keyed by the recipe's TEXT id, kept in sync by triggers.
-- Chosen over external-content FTS because recipes uses a TEXT primary key, which
-- makes the external-content/rowid variant fragile. Backfill is handled in db.ts.
CREATE VIRTUAL TABLE IF NOT EXISTS recipes_fts USING fts5(
  recipe_id UNINDEXED,
  title,
  description
);

CREATE TRIGGER IF NOT EXISTS recipes_fts_ai AFTER INSERT ON recipes BEGIN
  INSERT INTO recipes_fts(recipe_id, title, description) VALUES (new.id, new.title, new.description);
END;

CREATE TRIGGER IF NOT EXISTS recipes_fts_ad AFTER DELETE ON recipes BEGIN
  DELETE FROM recipes_fts WHERE recipe_id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS recipes_fts_au AFTER UPDATE ON recipes BEGIN
  DELETE FROM recipes_fts WHERE recipe_id = old.id;
  INSERT INTO recipes_fts(recipe_id, title, description) VALUES (new.id, new.title, new.description);
END;

-- Local mirror of the USDA FoodData Central "SR Legacy" dataset (~7,800 generic
-- ingredients with per-100g nutrition). Bulk-loaded from data/usda-foods.json by
-- scripts/load-usda.mjs; the app only reads it, so no sync triggers are needed.
CREATE TABLE IF NOT EXISTS usda_foods (
  fdc_id INTEGER PRIMARY KEY,
  description TEXT,
  food_category TEXT,
  calories REAL,
  protein REAL,
  carbs REAL,
  fat REAL,
  fiber REAL,
  sugar REAL,
  sodium REAL
);

CREATE VIRTUAL TABLE IF NOT EXISTS usda_fts USING fts5(
  fdc_id UNINDEXED,
  description
);

-- Flavor network (Ahn et al., Nature Sci. Reports 2011, CC-BY-4.0): ingredients
-- linked to shared flavor compounds. Powers the pairing tool + flavor wheel.
-- Bulk-loaded from data/flavor-network.json by scripts/load-flavor.mjs.
CREATE TABLE IF NOT EXISTS flavor_ingredients (
  id INTEGER PRIMARY KEY,
  name TEXT,
  category TEXT,
  n_compounds INTEGER
);

CREATE TABLE IF NOT EXISTS flavor_compounds (
  id INTEGER PRIMARY KEY,
  name TEXT,
  idf REAL
);

CREATE TABLE IF NOT EXISTS flavor_ingredient_compounds (
  ingredient_id INTEGER,
  compound_id INTEGER
);

CREATE INDEX IF NOT EXISTS idx_fic_ingredient ON flavor_ingredient_compounds(ingredient_id);
CREATE INDEX IF NOT EXISTS idx_fic_compound ON flavor_ingredient_compounds(compound_id);
CREATE INDEX IF NOT EXISTS idx_flavor_ingredients_category ON flavor_ingredients(category);

-- Per-ingredient flavour NOTE PROFILES (for the flavour wheel), derived from
-- FlavorDB2 (cosylab.iiitd.edu.in/flavordb2, incorporating FlavorNet) via
-- scripts/load-notes.mjs. Its own research domain -- deliberately NOT linked to
-- the recipe/nutrition ingredients table.
CREATE TABLE IF NOT EXISTS note_ingredients (
  id INTEGER PRIMARY KEY,
  name TEXT,
  category TEXT
);

CREATE TABLE IF NOT EXISTS note_profiles (
  ingredient_id INTEGER,
  family TEXT,
  note TEXT,
  intensity REAL
);

CREATE INDEX IF NOT EXISTS idx_note_profiles_ing ON note_profiles(ingredient_id);
CREATE INDEX IF NOT EXISTS idx_note_ingredients_name ON note_ingredients(name);

-- Bridge between the (separate) flavor research domain and the recipe/nutrition
-- domain. The two keep their own tables and id spaces; this is the ONLY place
-- they touch. One row per (flavor note-ingredient, matched recipe-ingredient
-- name). Populated by scripts/load-flavor-links.mjs via normalized-name matching.
CREATE TABLE IF NOT EXISTS flavor_recipe_links (
  note_ingredient_id INTEGER NOT NULL,   -- flavor domain: note_ingredients.id
  match_name TEXT NOT NULL,              -- recipe domain: lower(trim(recipe_ingredients.name))
  ingredient_id TEXT,                    -- optional: ingredients.id if the recipe row was library-linked
  PRIMARY KEY (note_ingredient_id, match_name)
);
CREATE INDEX IF NOT EXISTS idx_frl_name ON flavor_recipe_links(match_name);
CREATE INDEX IF NOT EXISTS idx_frl_note ON flavor_recipe_links(note_ingredient_id);

-- Note-to-note association matrix: how much more two flavour notes co-occur across
-- ingredients than chance (lift/PMI), the evidence-based "affinity of each flavour".
-- Distinct from shared-compound aroma affinity. Both directions stored for lookup.
-- Populated by scripts/load-note-associations.mjs from note_profiles.
CREATE TABLE IF NOT EXISTS note_associations (
  note_a TEXT NOT NULL,
  note_b TEXT NOT NULL,
  family_a TEXT,
  family_b TEXT,
  cooccur INTEGER NOT NULL,
  lift REAL NOT NULL,
  PRIMARY KEY (note_a, note_b)
);
CREATE INDEX IF NOT EXISTS idx_na_a ON note_associations(note_a);

-- US local-food listings (farmers markets, CSAs, on-farm markets, food hubs,
-- agritourism) from the USDA Local Food Portal, geocoded to ZIP centroids.
-- Nationwide, filterable by state. Populated by scripts/load-farms.mjs.
CREATE TABLE IF NOT EXISTS local_farms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, category TEXT, state TEXT, city TEXT, street TEXT, zip TEXT,
  phone TEXT, website TEXT, lat REAL, lng REAL
);
CREATE INDEX IF NOT EXISTS idx_local_farms_state ON local_farms(state);

-- Real recipe co-occurrence between ingredients (FlavorGraph, derived from the
-- 1M-recipe Recipe1M corpus via NPMI). Empirical "actually cooked together"
-- signal — distinct from both aroma affinity and note-association harmony.
-- Names normalized (lowercase, spaces). Populated by scripts/load-cooccur.mjs.
CREATE TABLE IF NOT EXISTS ingredient_cooccur (
  name_a TEXT NOT NULL,
  name_b TEXT NOT NULL,
  score REAL NOT NULL,
  PRIMARY KEY (name_a, name_b)
);
CREATE INDEX IF NOT EXISTS idx_cooccur_a ON ingredient_cooccur(name_a);

-- What a pasted link actually is.
--
-- A URL dropped into a recipe's notes renders as a card naming the site and the
-- page rather than as forty characters of raw address. The title has to come
-- from the page itself, and fetching it on every render would be both slow and
-- rude to the site, so each one is fetched once and kept here.
--
-- Failures are cached too, with ok = 0: a link that 404s or times out should
-- not be retried every time the recipe is opened. Both are re-checked once
-- their expires_at passes.
CREATE TABLE IF NOT EXISTS link_previews (
  url TEXT PRIMARY KEY,
  ok INTEGER NOT NULL DEFAULT 1,
  title TEXT,
  site_name TEXT,
  description TEXT,
  fetched_at TEXT,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_link_previews_expires ON link_previews(expires_at);

-- A loose end the to-do page found and you have decided is not one. The key is
-- "<check>:<subject>" -- photo:rec_123, unlinked:cannoli dowels -- so a row
-- survives the thing being re-scanned but disappears if the check itself is
-- renamed, which is the right behaviour: a new check deserves a fresh look.
--
-- Nothing else reads this table. Dismissing hides the item from the list; it
-- never changes the recipe or the ingredient it points at.
CREATE TABLE IF NOT EXISTS todo_dismissals (
  key TEXT PRIMARY KEY,
  created_at TEXT
);

-- Imported cookbook files (PDF / EPUB the user owns). The file bytes live on
-- disk in BOOKS_DIR (a sibling dir that survives deploys); this row is metadata.
CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  title TEXT, author TEXT, format TEXT, filename TEXT,
  file_path TEXT, size_bytes INTEGER, page_count INTEGER,
  cover TEXT,            -- data-URI thumbnail (EPUB cover / PDF first page)
  created_at TEXT
);
`;
