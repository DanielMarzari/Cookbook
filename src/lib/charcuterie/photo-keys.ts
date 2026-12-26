import { getItem } from './items';
import type { Cut, Item } from './types';

/**
 * Photo keys: one ingredient, or one ingredient arranged a particular way.
 *
 * An ingredient does not always look like one thing. Soppressata is a flat red
 * coin and it is a rose, and a photograph of the coin is actively wrong on the
 * board when you picked the rose. So a photo can be filed against the
 * arrangement, not just the ingredient. Only where the shape truly differs —
 * see `ownPhoto` on `Cut`, which decides what gets a slot here.
 *
 * The key is the ingredient id, optionally followed by `--` and the arrangement
 * slug: `soppressata`, `soppressata--salami-rose`. It doubles as the filename
 * on disk, which is why it stays inside `[a-z0-9-]+`.
 *
 * `--` is the separator because no ingredient id contains one (checked across
 * all 202), so splitting on the first `--` always recovers the ingredient --
 * even for `prosciutto-cotto--folded-ribbons`, where a single dash would have
 * been ambiguous against `prosciutto`.
 *
 * The arrangement is keyed by its NAME, slugged, not by its position in the
 * list. Position would be quietly wrong the moment anybody reorders a `cuts`
 * array: every photo would still resolve, just to the wrong arrangement, and
 * nothing would look broken enough to notice. A rename orphans its photo
 * instead, which is visible and fixed by uploading again.
 */
export const KEY_SEP = '--';

/** `"Grissini Wraps"` -> `"grissini-wraps"`. */
export function cutSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The key a photo is filed under. Omit the arrangement for the ingredient's
 *  general picture -- the one used wherever an arrangement has none of its own. */
export function photoKey(itemId: string, cutName?: string | null): string {
  const slug = cutName ? cutSlug(cutName) : '';
  return slug ? `${itemId}${KEY_SEP}${slug}` : itemId;
}

export interface ParsedKey {
  itemId: string;
  /** Empty for an ingredient's general photo. */
  cutSlug: string;
}

export function parsePhotoKey(key: string): ParsedKey {
  const at = key.indexOf(KEY_SEP);
  if (at === -1) return { itemId: key, cutSlug: '' };
  return { itemId: key.slice(0, at), cutSlug: key.slice(at + KEY_SEP.length) };
}

/** The arrangement a key names, if it names a real one. */
export function cutForKey(key: string): { item: Item; cut?: Cut } | null {
  const { itemId, cutSlug: slug } = parsePhotoKey(key);
  const item = getItem(itemId);
  if (!item) return null;
  if (!slug) return { item };
  const cut = item.cuts.find((c) => cutSlug(c.name) === slug);
  return cut ? { item, cut } : null;
}

/**
 * Whether this key names something real, for request validation.
 *
 * Shape alone is not enough: `beef--nonsense` is shaped like a key and is not
 * one. Checking it against the catalogue is what stops a typo from writing a
 * file that nothing will ever read.
 */
export function isPhotoKey(key: string): boolean {
  return /^[a-z0-9-]+$/.test(key) && cutForKey(key) !== null;
}

/**
 * Where to look for this arrangement's picture, best first.
 *
 * An arrangement falls back to its ingredient's general photo, so supplying one
 * picture for prosciutto still covers all three arrangements until you get
 * round to shooting them separately. Nothing falls the other way: the general
 * photo is never satisfied by one arrangement's picture, because "prosciutto"
 * shown as the ruffle is a claim about prosciutto that the ruffle photo does
 * not support.
 */
export function photoKeyChain(itemId: string, cutName?: string | null): string[] {
  const specific = photoKey(itemId, cutName);
  return specific === itemId ? [itemId] : [specific, itemId];
}

/**
 * The arrangements of this ingredient worth photographing separately.
 *
 * This used to be "every arrangement, if there is more than one", which filed
 * a photo slot against each of a hundred ways to put a thing on a board. Most
 * of them wanted the same picture twice: almonds in a bowl and almonds filling
 * a gap are one photograph of almonds. Now each arrangement has to say so —
 * see `ownPhoto` on `Cut` for what earns it.
 *
 * Note it no longer depends on how many arrangements an ingredient has. One
 * distinct shape among three ordinary ones still gets its own row, because the
 * question is whether the picture differs, not how much company it keeps.
 */
export function photographableCuts(item: Item): Cut[] {
  return item.cuts.filter((c) => c.ownPhoto);
}
