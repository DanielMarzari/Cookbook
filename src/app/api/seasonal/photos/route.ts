import { NextResponse } from 'next/server';
import { readImageFromForm } from '@/lib/photo-store';
import { isProduceSlug, produceForSlug, produceSlug, seasonalPhotos } from '@/lib/seasonal/photos';

export const dynamic = 'force-dynamic';

/** Which produce you've supplied a photo for by hand. */
export async function GET() {
  return NextResponse.json({ custom: await seasonalPhotos.list() });
}

/**
 * Take a photo for one crop, by upload or by URL.
 *
 * Accepts either the slug or the display name in `produce`, because the name is
 * what is on screen and the slug is what is on disk, and making the caller know
 * which one this wants is a trap worth not setting.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const raw = String(form.get('produce') ?? '').trim();
  const slug = isProduceSlug(raw) ? raw : produceSlug(raw);
  const entry = produceForSlug(slug);
  if (!entry) {
    return NextResponse.json({ error: `nothing in the calendar called “${raw}”` }, { status: 400 });
  }

  const read = await readImageFromForm(form);
  if ('error' in read) return NextResponse.json({ error: read.error }, { status: 400 });

  // preview=1 processes and hands the picture straight back without storing it,
  // so it can be seen before it replaces anything.
  const preview = String(form.get('preview') ?? '') === '1';
  try {
    return NextResponse.json(await seasonalPhotos.ingest(slug, read.buf, { save: !preview }));
  } catch (e) {
    return NextResponse.json({ error: `could not process: ${(e as Error).message}` }, { status: 500 });
  }
}

/** Drop a hand-supplied photo. There is nothing behind it — produce has no
 *  fetched pool — so the row goes back to having no picture. */
export async function DELETE(req: Request) {
  const slug = new URL(req.url).searchParams.get('id') ?? '';
  if (!isProduceSlug(slug)) return NextResponse.json({ error: 'bad id' }, { status: 400 });
  await seasonalPhotos.remove(slug);
  return NextResponse.json({ ok: true });
}
