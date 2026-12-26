import { readFile } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { isProduceSlug, seasonalPhotos } from '@/lib/seasonal/photos';

/**
 * One URL per crop picture, so the calendar never has to know where the file
 * lives. 404 when nothing has been uploaded — the calendar draws its own
 * lettering in that case rather than a broken frame.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Validated against the calendar, which also keeps a traversal out of a value
  // that is about to become a filename.
  if (!isProduceSlug(id)) return new NextResponse('bad id', { status: 400 });

  try {
    const buf = await readFile(seasonalPhotos.photoPath(id));
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        'Content-Type': 'image/webp',
        // Short, because the whole point of the desk is replacing these and
        // seeing the change. The browser still skips the re-download while you
        // scroll the list.
        'Cache-Control': 'public, max-age=60, must-revalidate',
      },
    });
  } catch {
    return new NextResponse('not found', { status: 404 });
  }
}
