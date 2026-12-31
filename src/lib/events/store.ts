import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import type { DinnerEvent, EventDish, EventGuest, DietTag } from './types';
import type { Person, PersonInput, PersonRow, PersonSuggestion } from './people';
import { DIET_CHIPS, DIET_TAGS } from './types';
import { isDishShape } from './shapes';
import { tagsForIngredients } from './diet';
import { DEFAULT_STYLE, DEFAULT_STOCK, DEFAULT_FRAME, MENU_STYLES, MENU_STOCKS, MENU_FRAMES } from './styles';

/* ── rows in, typed values out ─────────────────────────────── */

type DishRow = Omit<EventDish, 'contains' | 'is_choice' | 'shape'> & {
  contains: string | null;
  is_choice: number;
  shape: string | null;
};
type GuestRow = Omit<EventGuest, 'avoids'> & { avoids: string | null };

/** A malformed JSON column shouldn't take the page down — degrade to empty. */
function parseList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function hydrateDish(r: DishRow): EventDish {
  return {
    ...r,
    contains: parseList(r.contains).filter((t): t is DietTag => (DIET_TAGS as readonly string[]).includes(t)),
    is_choice: Boolean(r.is_choice),
    // An id this build doesn't know about prints nothing rather than a hole.
    shape: isDishShape(r.shape) ? r.shape : null,
  };
}

function hydrateGuest(r: GuestRow): EventGuest {
  return { ...r, avoids: parseList(r.avoids) };
}

/* ── slugs ─────────────────────────────────────────────────── */

/**
 * The slug is the only thing between a stranger and the invitation, since the
 * guest page sits outside the site password. So it is a readable stem plus real
 * entropy rather than a tidy guessable one — "sept-dinner" would be found by
 * anyone who tried twice.
 */
export function makeSlug(title: string, date: string): string {
  const stem =
    title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'dinner';
  const month = (date.split('-')[1] ?? '').replace(/\D/g, '');
  const day = (date.split('-')[2] ?? '').replace(/\D/g, '');
  const rand = randomUUID().replace(/-/g, '').slice(0, 10);
  return [stem, month && day ? `${month}${day}` : '', rand].filter(Boolean).join('-');
}

/* ── reads ─────────────────────────────────────────────────── */

export function listEvents(ownerId: string): DinnerEvent[] {
  return getDb()
    .prepare('SELECT * FROM events WHERE owner_id = ? ORDER BY event_date DESC, created_at DESC')
    .all(ownerId) as DinnerEvent[];
}

/** Undefined for somebody else's dinner, exactly as for one that never existed. */
export function getEvent(id: string, ownerId: string): DinnerEvent | undefined {
  return getDb()
    .prepare('SELECT * FROM events WHERE id = ? AND owner_id = ?')
    .get(id, ownerId) as DinnerEvent | undefined;
}

/**
 * By slug, for the guest page at /e/<slug>.
 *
 * Deliberately NOT filtered by owner: a guest holds a link and has no account
 * at all, so there is nobody to match against. The slug is the authorisation,
 * and the public route reads only what a guest may see.
 */
export function getEventBySlug(slug: string): DinnerEvent | undefined {
  return getDb().prepare('SELECT * FROM events WHERE slug = ?').get(slug) as DinnerEvent | undefined;
}

export function dishesFor(eventId: string): EventDish[] {
  const rows = getDb()
    .prepare('SELECT * FROM event_dishes WHERE event_id = ? ORDER BY course_index, order_index')
    .all(eventId) as DishRow[];
  return rows.map(hydrateDish);
}

export function guestsFor(eventId: string): EventGuest[] {
  const rows = getDb()
    .prepare('SELECT * FROM event_guests WHERE event_id = ? ORDER BY created_at')
    .all(eventId) as GuestRow[];
  return rows.map(hydrateGuest);
}

/* ── writes ────────────────────────────────────────────────── */

export interface EventInput {
  title?: string;
  host?: string | null;
  event_date?: string;
  start_time?: string | null;
  end_time?: string | null;
  location?: string | null;
  directions?: string | null;
  seats?: number | null;
  expect?: string | null;
  dress?: string | null;
  bring?: string | null;
  style?: string;
  stock?: string;
  status?: string;
  allow_plus_ones?: boolean | number;
  ask_dietary?: boolean | number;
  seating?: boolean | number;
  show_date?: boolean | number;
  frame?: string;
}

const STYLE_IDS = new Set(MENU_STYLES.map((s) => s.id));
const STOCK_IDS = new Set(MENU_STOCKS.map((s) => s.id));
const FRAME_IDS = new Set(MENU_FRAMES.map((f) => f.id));
const STATUSES = new Set(['draft', 'open', 'closed']);

export function createEvent(input: EventInput, ownerId: string): DinnerEvent {
  const db = getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  // Store the day as a day. Turning it into an instant makes it UTC midnight,
  // which is the day before everywhere west of Greenwich.
  const date = (input.event_date ?? '').slice(0, 10) || now.slice(0, 10);
  const title = input.title?.trim() || 'Dinner';

  db.prepare(
    `INSERT INTO events (id, slug, title, host, event_date, start_time, end_time, location,
       directions, seats, expect, dress, bring, style, stock, frame, status, created_at, updated_at,
       owner_id)
     VALUES (@id, @slug, @title, @host, @event_date, @start_time, @end_time, @location,
       @directions, @seats, @expect, @dress, @bring, @style, @stock, @frame, @status, @now, @now,
       @owner_id)`,
  ).run({
    id,
    slug: makeSlug(title, date),
    title,
    host: input.host ?? null,
    event_date: date,
    start_time: input.start_time ?? null,
    end_time: input.end_time ?? null,
    location: input.location ?? null,
    directions: input.directions ?? null,
    seats: input.seats ?? null,
    expect: input.expect ?? null,
    dress: input.dress ?? null,
    bring: input.bring ?? null,
    style: input.style && STYLE_IDS.has(input.style) ? input.style : DEFAULT_STYLE,
    stock: input.stock && STOCK_IDS.has(input.stock) ? input.stock : DEFAULT_STOCK,
    frame: input.frame && FRAME_IDS.has(input.frame) ? input.frame : DEFAULT_FRAME,
    status: input.status && STATUSES.has(input.status) ? input.status : 'draft',
    now,
    owner_id: ownerId,
  });

  return getEvent(id, ownerId)!;
}

export function updateEvent(id: string, input: EventInput, ownerId: string): DinnerEvent | undefined {
  // Reading it back through the owner-scoped getter is the permission check:
  // somebody else's dinner simply is not there to update.
  const existing = getEvent(id, ownerId);
  if (!existing) return undefined;

  const sets: string[] = [];
  const params: Record<string, unknown> = { id, now: new Date().toISOString() };

  const put = (col: string, val: unknown) => {
    sets.push(`${col} = @${col}`);
    params[col] = val;
  };

  if (input.title !== undefined) put('title', input.title.trim() || 'Dinner');
  if (input.host !== undefined) put('host', input.host);
  if (input.event_date !== undefined) put('event_date', input.event_date.slice(0, 10));
  if (input.start_time !== undefined) put('start_time', input.start_time);
  if (input.end_time !== undefined) put('end_time', input.end_time);
  if (input.location !== undefined) put('location', input.location);
  if (input.directions !== undefined) put('directions', input.directions);
  if (input.seats !== undefined) put('seats', input.seats);
  if (input.expect !== undefined) put('expect', input.expect);
  if (input.dress !== undefined) put('dress', input.dress);
  if (input.bring !== undefined) put('bring', input.bring);
  // An unknown id would blank the card, so ignore it rather than store it.
  if (input.style !== undefined && STYLE_IDS.has(input.style)) put('style', input.style);
  if (input.stock !== undefined && STOCK_IDS.has(input.stock)) put('stock', input.stock);
  if (input.status !== undefined && STATUSES.has(input.status)) put('status', input.status);
  if (input.allow_plus_ones !== undefined) put('allow_plus_ones', input.allow_plus_ones ? 1 : 0);
  if (input.ask_dietary !== undefined) put('ask_dietary', input.ask_dietary ? 1 : 0);
  if (input.seating !== undefined) put('seating', input.seating ? 1 : 0);
  if (input.frame !== undefined && FRAME_IDS.has(input.frame)) put('frame', input.frame);
  if (input.show_date !== undefined) put('show_date', input.show_date ? 1 : 0);

  if (sets.length === 0) return existing;
  getDb().prepare(`UPDATE events SET ${sets.join(', ')}, updated_at = @now WHERE id = @id`).run(params);
  return getEvent(id, ownerId);
}

/** True if a dinner of yours was deleted; false if there was none to delete. */
export function deleteEvent(id: string, ownerId: string): boolean {
  // The child rows name the parent with ON DELETE CASCADE, but foreign_keys is
  // only ON for connections that set it — delete explicitly so a stray pragma
  // can't leave orphaned dishes behind.
  const db = getDb();
  // Somebody else's dinner is not deletable by naming its id: the owner clause
  // on the parent is what the whole transaction turns on, so check it first
  // rather than letting the child deletes run against a row that will survive.
  const mine = db.prepare('SELECT id FROM events WHERE id = ? AND owner_id = ?').get(id, ownerId);
  if (!mine) return false;

  db.transaction(() => {
    db.prepare('DELETE FROM event_dishes WHERE event_id = ?').run(id);
    db.prepare('DELETE FROM event_guests WHERE event_id = ?').run(id);
    db.prepare('DELETE FROM events WHERE id = ? AND owner_id = ?').run(id, ownerId);
  })();
  return true;
}

export interface DishInput {
  course_index: number;
  course_name?: string | null;
  order_index?: number;
  recipe_id?: string | null;
  title: string;
  subtitle?: string | null;
  contains?: string[];
  is_choice?: boolean;
  shape?: string | null;
}

/**
 * Replace the whole menu in one go.
 *
 * The editor sends the card as it now stands rather than a diff — a menu is
 * small, and reconciling per-dish edits buys nothing but a class of bug where
 * the card on screen and the rows in the table drift apart.
 */
export function setDishes(eventId: string, dishes: DishInput[]): EventDish[] {
  const db = getDb();
  db.transaction(() => {
    db.prepare('DELETE FROM event_dishes WHERE event_id = ?').run(eventId);
    const ins = db.prepare(
      `INSERT INTO event_dishes (id, event_id, course_index, course_name, order_index,
         recipe_id, title, subtitle, contains, is_choice, shape)
       VALUES (@id, @event_id, @course_index, @course_name, @order_index,
         @recipe_id, @title, @subtitle, @contains, @is_choice, @shape)`,
    );
    // A dish typed as one of your recipes should know which one, branches
    // included — the rose cardamom on the card is that recipe, not its base.
    // Either name finds it: the card may carry the menu name, the kitchen the
    // recipe title, and both should land on the same row.
    const ingredientNames = db.prepare(
      `SELECT name FROM recipe_ingredients WHERE recipe_id = ? AND name <> '---OR---' ORDER BY order_index`,
    );
    const byTitle = db.prepare(
      `SELECT id FROM recipes
        WHERE LOWER(title) = LOWER(?) OR LOWER(TRIM(COALESCE(menu_name, ''))) = LOWER(?)
        LIMIT 1`,
    );

    dishes.forEach((d, i) => {
      const title = String(d.title ?? '').trim();
      if (!title) return; // a nameless dish is a blank line on the card
      const matched = d.recipe_id ?? (byTitle.get(title, title) as { id: string } | undefined)?.id ?? null;
      let contains = (d.contains ?? []).filter((t) => (DIET_TAGS as readonly string[]).includes(t));

      // Where nothing was said and the dish names one of your recipes, read the
      // tags off its ingredients. An untagged dish used to mean "safe for
      // everyone", so a birria with no tags was offered to a vegetarian.
      if (contains.length === 0 && matched) {
        const names = (
          ingredientNames.all(matched) as { name: string }[]
        ).map((r) => r.name);
        contains = tagsForIngredients(names);
      }
      ins.run({
        id: randomUUID(),
        event_id: eventId,
        course_index: Number.isFinite(d.course_index) ? d.course_index : 0,
        course_name: d.course_name ?? null,
        order_index: d.order_index ?? i,
        recipe_id: matched,
        title,
        subtitle: d.subtitle ?? null,
        contains: contains.length ? JSON.stringify(contains) : null,
        is_choice: d.is_choice ? 1 : 0,
        shape: isDishShape(d.shape) ? d.shape : null,
      });
    });
  })();
  return dishesFor(eventId);
}

export interface GuestInput {
  name: string;
  rsvp?: 'yes' | 'no' | null;
  plus_ones?: number;
  avoids?: string[];
  note?: string | null;
}

/**
 * Record a reply.
 *
 * Matched on name within the event, so someone who opens the link twice — or
 * changes their mind on Friday — updates their row instead of appearing twice
 * and being counted twice in the coverage check.
 */
/** Why a guest write was refused. */
export type GuestWriteResult =
  | { ok: true; guest: EventGuest }
  | { ok: false; reason: 'name' | 'duplicate' | 'missing' };

/**
 * Record a reply, or edit one.
 *
 * Two callers with two different keys. A guest answering the invitation has no
 * id to give, so they are matched on name within the event — which is what
 * makes opening the link twice, or changing their mind on Friday, update their
 * row instead of appearing twice and being counted twice in the coverage
 * check. The host editing the list passes `guestId`, which is the only way to
 * correct a misspelled name: matching on the name is no use when the name is
 * the thing being changed.
 */
export function upsertGuest(
  eventId: string,
  input: GuestInput,
  guestId?: string,
): GuestWriteResult {
  const db = getDb();
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name) return { ok: false, reason: 'name' };

  const existing = (
    guestId
      ? db.prepare('SELECT * FROM event_guests WHERE id = ? AND event_id = ?').get(guestId, eventId)
      : db
          .prepare('SELECT * FROM event_guests WHERE event_id = ? AND LOWER(name) = LOWER(?)')
          .get(eventId, name)
  ) as GuestRow | undefined;

  // An id that names nobody at this dinner is not something to quietly create.
  if (guestId && !existing) return { ok: false, reason: 'missing' };

  // Renaming somebody to a name already at this table would make two rows the
  // coverage check reads as two people, and the guest book match ambiguous.
  if (existing) {
    const clash = db
      .prepare('SELECT id FROM event_guests WHERE event_id = ? AND LOWER(name) = LOWER(?) AND id <> ?')
      .get(eventId, name, existing.id);
    if (clash) return { ok: false, reason: 'duplicate' };
  }

  const now = new Date().toISOString();
  const rsvp = input.rsvp === 'yes' || input.rsvp === 'no' ? input.rsvp : null;
  const plus = Math.max(0, Math.min(10, Math.trunc(Number(input.plus_ones ?? 0)) || 0));
  const avoids = (input.avoids ?? []).filter((a) => typeof a === 'string').slice(0, 20);
  const note = input.note ? String(input.note).slice(0, 2000) : null;

  if (existing) {
    db.prepare(
      `UPDATE event_guests SET name = @name, rsvp = @rsvp, plus_ones = @plus_ones,
         avoids = @avoids, note = @note, updated_at = @now WHERE id = @id`,
    ).run({ id: existing.id, name, rsvp, plus_ones: plus, avoids: JSON.stringify(avoids), note, now });
    return {
      ok: true,
      guest: hydrateGuest(db.prepare('SELECT * FROM event_guests WHERE id = ?').get(existing.id) as GuestRow),
    };
  }

  const id = randomUUID();
  db.prepare(
    `INSERT INTO event_guests (id, event_id, name, rsvp, plus_ones, avoids, note, created_at, updated_at)
     VALUES (@id, @event_id, @name, @rsvp, @plus_ones, @avoids, @note, @now, @now)`,
  ).run({ id, event_id: eventId, name, rsvp, plus_ones: plus, avoids: JSON.stringify(avoids), note, now });
  return {
    ok: true,
    guest: hydrateGuest(db.prepare('SELECT * FROM event_guests WHERE id = ?').get(id) as GuestRow),
  };
}

/** True if a guest at this dinner was deleted; false if there was none. */
export function deleteGuest(eventId: string, guestId: string): boolean {
  const res = getDb()
    .prepare('DELETE FROM event_guests WHERE id = ? AND event_id = ?')
    .run(guestId, eventId);
  return res.changes > 0;
}

/* ───────────────────────────────────────────────────────────────
 * The guest book.
 *
 * Standing records of the people you cook for, as opposed to the replies above,
 * which belong to one dinner. The pure half — how a name matches a reply, and
 * how a written word is matched against a menu — is in ./people, so that the
 * editor can import it without dragging SQLite into the browser bundle.
 * ─────────────────────────────────────────────────────────────── */

/** The four JSON columns, parsed. */
function hydratePerson(r: PersonRow): Person {
  return {
    ...r,
    avoids: parseList(r.avoids),
    allergies: parseList(r.allergies),
    dislikes: parseList(r.dislikes),
    likes: parseList(r.likes),
  };
}

/* ── the guest book: reads ─────────────────────────────────────────────────── */

export function listPeople(ownerId: string): Person[] {
  const rows = getDb()
    .prepare('SELECT * FROM people WHERE owner_id = ? ORDER BY name COLLATE NOCASE')
    .all(ownerId) as PersonRow[];
  return rows.map(hydratePerson);
}

export function getPerson(id: string, ownerId: string): Person | undefined {
  const row = getDb()
    .prepare('SELECT * FROM people WHERE id = ? AND owner_id = ?')
    .get(id, ownerId) as PersonRow | undefined;
  return row ? hydratePerson(row) : undefined;
}

/**
 * How many of your dinners each person has said yes to.
 *
 * Counted by name against `event_guests`, which is the only link there is — a
 * guest answering an invitation has no account to match on. Restricted to your
 * own dinners so another account's Sarah is never counted as yours.
 */
export function dinnerCounts(ownerId: string): Map<string, number> {
  const rows = getDb()
    .prepare(
      `SELECT LOWER(g.name) AS key, COUNT(*) AS n
         FROM event_guests g
         JOIN events e ON e.id = g.event_id
        WHERE e.owner_id = ? AND g.rsvp = 'yes'
        GROUP BY LOWER(g.name)`,
    )
    .all(ownerId) as { key: string; n: number }[];
  return new Map(rows.map((r) => [r.key, r.n]));
}

/**
 * Everybody who has ever answered one of your invitations and is not yet in the
 * book.
 *
 * The roster would otherwise start empty and stay empty, while the answers to
 * the question it asks — who comes to dinner, and what did they say they
 * avoid — are already sitting in the replies. Offered as a suggestion rather
 * than imported, because a name typed into an invitation is not always a person
 * you keep a record of.
 */
export function suggestFromReplies(ownerId: string): PersonSuggestion[] {
  const rows = getDb()
    .prepare(
      `SELECT g.name AS name, g.avoids AS avoids, g.note AS note, g.updated_at AS updated_at
         FROM event_guests g
         JOIN events e ON e.id = g.event_id
        WHERE e.owner_id = ?
          AND NOT EXISTS (
            SELECT 1 FROM people p
             WHERE p.owner_id = e.owner_id AND LOWER(p.name) = LOWER(g.name)
          )
        ORDER BY g.updated_at DESC`,
    )
    .all(ownerId) as { name: string; avoids: string | null; note: string | null; updated_at: string | null }[];

  // One entry per person, not per reply: somebody who has come to four dinners
  // is one suggestion carrying everything those four replies said between them.
  const byName = new Map<string, PersonSuggestion>();
  for (const r of rows) {
    const key = r.name.toLowerCase();
    const existing = byName.get(key);
    if (existing) {
      existing.dinners += 1;
      for (const a of parseList(r.avoids)) if (!existing.avoids.includes(a)) existing.avoids.push(a);
      if (!existing.note && r.note) existing.note = r.note;
      continue;
    }
    byName.set(key, { name: r.name, avoids: parseList(r.avoids), note: r.note, dinners: 1 });
  }
  return [...byName.values()];
}

/* ── the guest book: writes ────────────────────────────────────────────────── */

const CHIP_IDS = new Set(DIET_CHIPS.map((c) => c.id));

/** Trim, drop blanks, dedupe case-insensitively, cap. Free-text lists are typed
 *  by hand, so "Mushrooms" and "mushrooms " are one entry. */
function cleanWords(words: string[] | undefined): string[] {
  if (!words) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of words) {
    if (typeof raw !== 'string') continue;
    const w = raw.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!w) continue;
    const key = w.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
    if (out.length >= 40) break;
  }
  return out;
}

/**
 * Create or update one person.
 *
 * Keyed by id when editing and by name when not, so adding somebody who is
 * already in the book corrects their row instead of making a second Sarah —
 * which is the failure that would make the name-matching below unreliable.
 */
/** Why a write was refused, so the page can say which. */
export type PersonWriteResult =
  | { ok: true; person: Person }
  | { ok: false; reason: 'name' | 'duplicate' | 'missing' };

/**
 * Write one person: a new row when `id` is absent, that row when it is given.
 *
 * Deliberately NOT an upsert on the name. It was, briefly, and that meant
 * adding somebody already in the book quietly replaced everything known about
 * them with the blank form that had just been typed — the one place in here
 * where a record of an allergy could disappear without anyone being told.
 * Adding a name that is taken is now refused, and editing goes through the id.
 */
export function upsertPerson(input: PersonInput, ownerId: string, id?: string): PersonWriteResult {
  const db = getDb();
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name) return { ok: false, reason: 'name' };

  const existing = id
    ? (db.prepare('SELECT * FROM people WHERE id = ? AND owner_id = ?').get(id, ownerId) as PersonRow | undefined)
    : undefined;
  // An id that names nobody of yours is not something to quietly create.
  if (id && !existing) return { ok: false, reason: 'missing' };

  // Two people are not one because the host retyped a name, and the unique
  // index would refuse this anyway — better a sentence than a 500.
  const clash = db
    .prepare('SELECT id FROM people WHERE owner_id = ? AND LOWER(name) = LOWER(?) AND id <> ?')
    .get(ownerId, name, existing?.id ?? '') as { id: string } | undefined;
  if (clash) return { ok: false, reason: 'duplicate' };

  const now = new Date().toISOString();
  const fields = {
    name,
    avoids: JSON.stringify((input.avoids ?? []).filter((a) => CHIP_IDS.has(a))),
    allergies: JSON.stringify(cleanWords(input.allergies)),
    dislikes: JSON.stringify(cleanWords(input.dislikes)),
    likes: JSON.stringify(cleanWords(input.likes)),
    note: input.note ? String(input.note).slice(0, 2000) : null,
    now,
  };

  if (existing) {
    db.prepare(
      `UPDATE people SET name = @name, avoids = @avoids, allergies = @allergies,
         dislikes = @dislikes, likes = @likes, note = @note, updated_at = @now
       WHERE id = @id`,
    ).run({ ...fields, id: existing.id });
    return { ok: true, person: getPerson(existing.id, ownerId)! };
  }

  const newId = randomUUID();
  db.prepare(
    `INSERT INTO people (id, owner_id, name, avoids, allergies, dislikes, likes, note, created_at, updated_at)
     VALUES (@id, @owner_id, @name, @avoids, @allergies, @dislikes, @likes, @note, @now, @now)`,
  ).run({ ...fields, id: newId, owner_id: ownerId });
  return { ok: true, person: getPerson(newId, ownerId)! };
}

/** True if one of yours was deleted; false if there was none to delete. */
export function deletePerson(id: string, ownerId: string): boolean {
  const res = getDb().prepare('DELETE FROM people WHERE id = ? AND owner_id = ?').run(id, ownerId);
  return res.changes > 0;
}
