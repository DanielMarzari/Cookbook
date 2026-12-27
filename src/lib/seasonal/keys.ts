/**
 * How a crop is named on disk and at a URL.
 *
 * Kept apart from `./photos` because that module reaches for `node:fs` and the
 * calendar is a client component: both halves need the same slug, and only one
 * of them can touch the filesystem.
 */

/**
 * Produce is keyed by its slugged name, because that is the only stable handle
 * it has — these entries have no ids, and giving them some now would mean a
 * second list to keep in step with the first.
 *
 * The cost is that renaming a crop orphans its picture. That is the visible
 * failure rather than the silent one: an orphan shows as a missing photo you
 * can re-upload, where a positional key would have kept resolving to the wrong
 * thing.
 */
export function produceSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function photoUrl(slug: string): string {
  return `/api/seasonal/photo/${slug}`;
}
