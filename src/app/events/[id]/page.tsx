import { notFound } from 'next/navigation';
import EventEditor from '@/components/events/EventEditor';
import { dishesFor, getEvent, guestsFor } from '@/lib/events/store';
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

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) notFound();
  const event = getEvent(id, user.id);
  if (!event) notFound();

  return (
    <EventEditor
      event={event}
      dishes={dishesFor(id)}
      guests={guestsFor(id)}
      recipes={recipeTitles(user.id)}
    />
  );
}
