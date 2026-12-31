import { notFound } from 'next/navigation';
import EventEditor from '@/components/events/EventEditor';
import { dishesFor, getEvent, guestsFor, listPeople } from '@/lib/events/store';
import { menuFlags, nameKey } from '@/lib/events/people';
import type { CheckableDish, Person } from '@/lib/events/people';
import type { EventDish, EventGuest } from '@/lib/events/types';
import { getDb } from '@/lib/db';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  const event = user ? getEvent(id, user.id) : undefined;
  return { title: event ? `${event.title} · Dinners · Cookbook` : 'Cookbook' };
}

/** Titles for the dish autocomplete — a dish is usually one of your recipes. */
/**
 * Everything cookable, branches included.
 *
 * This listed bases only, which meant you could put "Ice Cream" on a menu but
 * not the rose cardamom one — and the branch is usually the thing you are
 * actually making. A variation's title already carries its base ("Sorbet —
 * Apple Cider"), so the list reads without any extra scaffolding.
 */
function recipeTitles(ownerId: string) {
  try {
    return getDb()
      .prepare(
        `SELECT r.id,
                COALESCE(NULLIF(TRIM(r.menu_name), ''), r.title) AS title,
                r.title AS recipe_title,
                r.parent_recipe_id IS NOT NULL AS is_variation
           FROM recipes r
          WHERE r.owner_id = ?
          ORDER BY COALESCE((SELECT b.title FROM recipes b WHERE b.id = r.parent_recipe_id), r.title),
                   r.parent_recipe_id IS NOT NULL,
                   r.title`,
      )
      .all(ownerId) as { id: string; title: string; recipe_title: string; is_variation: number }[];
  } catch {
    return [];
  }
}


/**
 * What is actually in each dish, for the written-down check.
 *
 * A dish that is one of your recipes can be read ingredient by ingredient, so
 * "allergic to mushrooms" catches a tart whose list says cremini and whose name
 * says nothing. A dish that is not — something bought, something improvised —
 * can only be read by its name, and `hasRecipe` carries that difference through
 * so the panel can say so rather than letting silence pass for safety.
 */
function checkableDishes(dishes: EventDish[]): CheckableDish[] {
  const names = getDb().prepare(
    `SELECT name FROM recipe_ingredients
      WHERE recipe_id = ? AND name <> '---OR---' ORDER BY order_index`,
  );
  return dishes.map((d) => ({
    title: d.title,
    subtitle: d.subtitle,
    hasRecipe: !!d.recipe_id,
    ingredients: d.recipe_id
      ? (names.all(d.recipe_id) as { name: string }[]).map((r) => r.name)
      : [],
  }));
}

/**
 * The book, narrowed to the people at this table.
 *
 * Matched by name, which is the only join there is — a guest filling in an
 * invitation has no account. Somebody in the book who isn't coming is not this
 * dinner's problem, so they are left out rather than warned about.
 */
function knownAmong(people: Person[], guests: EventGuest[]): Person[] {
  const here = new Set(guests.map((g) => nameKey(g.name)));
  return people.filter((p) => here.has(nameKey(p.name)));
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) notFound();
  const event = getEvent(id, user.id);
  if (!event) notFound();

  const dishes = dishesFor(id);
  const guests = guestsFor(id);
  const known = knownAmong(listPeople(user.id), guests);

  return (
    <EventEditor
      event={event}
      dishes={dishes}
      guests={guests}
      recipes={recipeTitles(user.id)}
      known={known}
      // Computed from the saved card rather than the one being typed: the
      // editor refreshes this page after every save, so the panel catches up a
      // moment after the menu does instead of flickering per keystroke.
      flags={menuFlags(checkableDishes(dishes), known)}
    />
  );
}
