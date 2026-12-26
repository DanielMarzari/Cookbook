import path from 'node:path';
import { makePhotoStore, type IngestResult } from '@/lib/photo-store';

/**
 * Ingredient photos you supply by hand.
 *
 * These live OUTSIDE the deploy target, next to the book files and for the same
 * reason: the standalone rsync runs with --delete against the app root, so
 * anything written inside it disappears on the next push. Override with
 * CHARCUTERIE_PHOTOS_DIR.
 *
 * The mechanics are in `@/lib/photo-store`, shared with seasonal produce. What
 * is charcuterie-specific is only this folder and the keys that go in it.
 */
export const CUSTOM_PHOTOS_DIR =
  process.env.CHARCUTERIE_PHOTOS_DIR || path.join(process.cwd(), '..', 'cookbook-charcuterie-photos');

const store = makePhotoStore(CUSTOM_PHOTOS_DIR);

export type { IngestResult };

export const customPhotoPath = (id: string): string => store.photoPath(id);
export const hasCustomPhoto = (id: string): Promise<boolean> => store.has(id);
export const listCustomPhotos = (): Promise<string[]> => store.list();
export const deleteCustomPhoto = (id: string): Promise<void> => store.remove(id);
export const ingestPhoto = (
  id: string,
  input: Buffer,
  opts: { save?: boolean } = {},
): Promise<IngestResult & { dataUrl?: string }> => store.ingest(id, input, opts);
