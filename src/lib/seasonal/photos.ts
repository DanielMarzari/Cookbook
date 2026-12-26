import path from 'node:path';
import { makePhotoStore } from '@/lib/photo-store';
import { ALL_PRODUCE } from '@/data/seasonal-regional';

/**
 * Pictures for the produce calendar.
 *
 * Its own folder, next to the charcuterie one and outside the deploy target for
 * the same reason: the standalone rsync runs with --delete against the app
 * root. Override with SEASONAL_PHOTOS_DIR.
 *
 * Kept apart from the charcuterie photos rather than merged into one pool.
 * The two catalogues overlap by name — both have a fig, both have a peach — but
 * they want different pictures: the board wants a fig quartered open on a
 * plate, the calendar wants a fig as you would meet it at the market. One pool
 * would have each feature quietly overwriting the other's work.
 */
export const SEASONAL_PHOTOS_DIR =
  process.env.SEASONAL_PHOTOS_DIR || path.join(process.cwd(), '..', 'cookbook-seasonal-photos');

export const seasonalPhotos = makePhotoStore(SEASONAL_PHOTOS_DIR);

/**
 * Produce is keyed by its slugged name, because that is the only stable handle
 * it has — these entries have no ids, and giving them some now would mean a
 * second list to keep in step with the first.
 *
 * The cost is that renaming a crop orphans its picture. That is the same deal
 * the charcuterie arrangements take, and it is the visible failure rather than
 * the silent one: an orphan shows as a missing photo you can re-upload, where a
 * positional key would have kept resolving to the wrong thing.
 */
export function produceSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const BY_SLUG = new Map(ALL_PRODUCE.map((p) => [produceSlug(p.name), p]));

export function produceForSlug(slug: string) {
  return BY_SLUG.get(slug) ?? null;
}

/** A slug has to name something in the calendar, which also keeps `..` and
 *  friends out of a value that becomes a filename. */
export function isProduceSlug(slug: string): boolean {
  return /^[a-z0-9-]+$/.test(slug) && BY_SLUG.has(slug);
}

export function photoUrl(slug: string): string {
  return `/api/seasonal/photo/${slug}`;
}
