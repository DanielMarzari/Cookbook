import { NextResponse } from 'next/server';
import { ingestPhoto, listCustomPhotos, deleteCustomPhoto } from '@/lib/charcuterie/photo-storage';
import { readImageFromForm } from '@/lib/photo-store';
import { getItem } from '@/lib/charcuterie/items';
import { cutSlug, isPhotoKey, photoKey } from '@/lib/charcuterie/photo-keys';

export const dynamic = 'force-dynamic';

/** Which ingredients — and which arrangements of them — you've supplied a photo
 *  for by hand. Arrangement entries carry the `item--arrangement` key. */
export async function GET() {
  return NextResponse.json({ custom: await listCustomPhotos() });
}

/**
 * Take a photo for one ingredient, by upload or by URL.
 *
 * The URL is fetched server-side and stored, never hotlinked — a link that
 * works today is a broken board in six months, and the file needs processing
 * into a cutout regardless.
 *
 * Pass `cut` (the arrangement's name, or its slug) to file the picture against
 * one way of arranging the ingredient rather than against the ingredient
 * itself. Omit it for the general picture, which every arrangement falls back
 * to.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const id = String(form.get('itemId') ?? '');
  const item = getItem(id);
  if (!/^[a-z0-9-]+$/.test(id) || !item) {
    return NextResponse.json({ error: 'unknown ingredient' }, { status: 400 });
  }

  // The arrangement is matched against the ingredient's own list, so a photo
  // can never be filed under an arrangement this ingredient does not have.
  const cutParam = String(form.get('cut') ?? '').trim();
  let key = id;
  if (cutParam) {
    const wanted = cutSlug(cutParam);
    const cut = item.cuts.find((c) => cutSlug(c.name) === wanted);
    if (!cut) {
      return NextResponse.json(
        { error: `${item.name} has no arrangement called “${cutParam}”` },
        { status: 400 },
      );
    }
    key = photoKey(id, cut.name);
  }

  const read = await readImageFromForm(form);
  if ('error' in read) return NextResponse.json({ error: read.error }, { status: 400 });
  const buf = read.buf;

  // preview=1 processes and hands the cutout straight back without storing it,
  // so a picture can be seen on the board before it replaces anything.
  const preview = String(form.get('preview') ?? '') === '1';
  try {
    const result = await ingestPhoto(key, buf, { save: !preview });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: `could not process: ${(e as Error).message}` }, { status: 500 });
  }
}

/**
 * Drop a hand-supplied photo and fall back to whatever is behind it: for an
 * arrangement that is the ingredient's general picture, for an ingredient the
 * fetched photo, and failing both the drawn motif.
 *
 * `id` is a photo key, so it takes `prosciutto` or `prosciutto--the-ruffle`.
 * Validated against the catalogue rather than only by shape — a key naming no
 * real arrangement would delete nothing, and silently reporting success for
 * that is how a stale picture gets blamed on the cache.
 */
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!isPhotoKey(id)) return NextResponse.json({ error: 'bad id' }, { status: 400 });
  await deleteCustomPhoto(id);
  return NextResponse.json({ ok: true });
}
