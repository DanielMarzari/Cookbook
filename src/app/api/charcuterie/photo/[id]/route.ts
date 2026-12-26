import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { customPhotoPath, hasCustomPhoto } from '@/lib/charcuterie/photo-storage';
import { parsePhotoKey, photoKeyChain } from '@/lib/charcuterie/photo-keys';

/**
 * One URL per picture, so the board never has to know where a photo came from.
 *
 * `id` is a photo key: `prosciutto` for the ingredient, or
 * `prosciutto--the-ruffle` for one arrangement of it. An arrangement with no
 * picture of its own falls back to the ingredient's general one, which is what
 * makes a single upload cover all three arrangements until the specific shots
 * exist. A hand-supplied image wins over the fetched one at each step; if
 * nothing matches, the caller gets a 404 and draws the motif instead.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Keys are catalogue slugs joined by `--`; anything else is someone walking
  // the disk. No dot and no slash can survive this, so the key is safe to use
  // as a filename below.
  if (!/^[a-z0-9-]+$/.test(id)) return new NextResponse('bad id', { status: 400 });

  const { itemId, cutSlug } = parsePhotoKey(id);
  for (const key of photoKeyChain(itemId, cutSlug || null)) {
    if (await hasCustomPhoto(key)) {
      return serve(customPhotoPath(key), true);
    }
  }

  // The fetched pool is per-ingredient only — there was never an arrangement
  // dimension to it — so the arrangement resolves to its ingredient here.
  return serve(path.join(process.cwd(), 'public', 'charcuterie', 'items', `${itemId}.webp`), false);
}

async function serve(file: string, custom: boolean): Promise<NextResponse> {
  try {
    const buf = await readFile(file);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'image/webp',
        // Custom photos change when you replace them; bundled ones never do.
        'Cache-Control': custom ? 'private, max-age=60' : 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return new NextResponse('no photo', { status: 404 });
  }
}
