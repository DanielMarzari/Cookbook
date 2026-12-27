import path from 'node:path';
import { makePhotoStore } from '@/lib/photo-store';
import { ALL_PRODUCE } from '@/data/seasonal-regional';
import { produceSlug } from '@/lib/seasonal/keys';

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

const BY_SLUG = new Map(ALL_PRODUCE.map((p) => [produceSlug(p.name), p]));

export function produceForSlug(slug: string) {
  return BY_SLUG.get(slug) ?? null;
}

/** A slug has to name something in the calendar, which also keeps `..` and
 *  friends out of a value that becomes a filename. */
export function isProduceSlug(slug: string): boolean {
  return /^[a-z0-9-]+$/.test(slug) && BY_SLUG.has(slug);
}

// Re-exported so server callers can keep reaching for them here.
export { produceSlug, photoUrl } from '@/lib/seasonal/keys';
