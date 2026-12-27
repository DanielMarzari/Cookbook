import { readFile, stat } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { isProduceSlug, seasonalPhotos } from '@/lib/seasonal/photos';

/**
 * One URL per crop picture, so the calendar never has to know where the file
 * lives. 404 when nothing has been uploaded — the calendar draws the family
 * colour in that case rather than a broken frame.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Validated against the calendar, which also keeps a traversal out of a value
  // that is about to become a filename.
  if (!isProduceSlug(id)) return new NextResponse('bad id', { status: 400 });

  const file = seasonalPhotos.photoPath(id);
  try {
    // A month on the calendar asks for dozens of these at once, so the cheap
    // answer matters: the tag changes when the file does, and an unchanged
    // picture comes back as an empty 304 instead of the bytes again.
    const info = await stat(file);
    const etag = `"${info.size.toString(36)}-${info.mtimeMs.toString(36)}"`;
    const headers = {
      'Content-Type': 'image/webp',
      ETag: etag,
      // Short, because the whole point of the desk is replacing these and
      // seeing the change — but a revalidation now costs a header, not a file.
      'Cache-Control': 'public, max-age=60, must-revalidate',
    };

    if (req.headers.get('if-none-match') === etag) {
      return new NextResponse(null, { status: 304, headers });
    }

    const buf = await readFile(file);
    return new NextResponse(new Uint8Array(buf), { headers });
  } catch {
    return new NextResponse('not found', { status: 404 });
  }
}
