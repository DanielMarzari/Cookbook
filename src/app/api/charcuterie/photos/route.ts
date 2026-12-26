import { NextResponse } from 'next/server';
import { ingestPhoto, listCustomPhotos, deleteCustomPhoto } from '@/lib/charcuterie/photo-storage';
import { readImageFromForm } from '@/lib/photo-store';
import { getItem } from '@/lib/charcuterie/items';

export const dynamic = 'force-dynamic';

/** Which ingredients you've supplied a photo for by hand. */
export async function GET() {
  return NextResponse.json({ custom: await listCustomPhotos() });
}

/**
 * Take a photo for one ingredient, by upload or by URL.
 *
 * The URL is fetched server-side and stored, never hotlinked — a link that
 * works today is a broken board in six months, and the file needs processing
 * into a cutout regardless.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const id = String(form.get('itemId') ?? '');
  if (!/^[a-z0-9-]+$/.test(id) || !getItem(id)) {
    return NextResponse.json({ error: 'unknown ingredient' }, { status: 400 });
  }

  const read = await readImageFromForm(form);
  if ('error' in read) return NextResponse.json({ error: read.error }, { status: 400 });
  const buf = read.buf;

  // preview=1 processes and hands the cutout straight back without storing it,
  // so a picture can be seen on the board before it replaces anything.
  const preview = String(form.get('preview') ?? '') === '1';
  try {
    const result = await ingestPhoto(id, buf, { save: !preview });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: `could not process: ${(e as Error).message}` }, { status: 500 });
  }
}

/** Drop a hand-supplied photo and fall back to the fetched one, or to the motif. */
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!/^[a-z0-9-]+$/.test(id)) return NextResponse.json({ error: 'bad id' }, { status: 400 });
  await deleteCustomPhoto(id);
  return NextResponse.json({ ok: true });
}
