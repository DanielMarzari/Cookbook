import { mkdir, writeFile, readdir, unlink, access } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/**
 * A folder of hand-supplied pictures, keyed by slug.
 *
 * This was the charcuterie board's photo desk and nothing about it was ever
 * about charcuterie — it is "take an upload, normalise it, put it somewhere the
 * deploy will not delete". Seasonal produce wanted the same thing, so the
 * machinery moved here and both features keep their own folder.
 *
 * The folder lives OUTSIDE the deploy target on purpose: the standalone rsync
 * runs with --delete against the app root, so anything written inside it
 * disappears on the next push.
 */
const SIZE = 768;

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

export interface IngestResult {
  id: string;
  /** True when the supplied image already had transparency. */
  cutout: boolean;
  note: string;
}

export interface PhotoStore {
  dir: string;
  photoPath(id: string): string;
  has(id: string): Promise<boolean>;
  list(): Promise<string[]>;
  remove(id: string): Promise<void>;
  ingest(id: string, input: Buffer, opts?: { save?: boolean }): Promise<IngestResult & { dataUrl?: string }>;
}

/**
 * Get the image bytes out of an upload form — either the file, or a URL we
 * fetch ourselves.
 *
 * A URL is always downloaded and stored, never hotlinked: a link that works
 * today is a broken page in six months, and the bytes need processing anyway.
 *
 * Returns a message instead of throwing, because every failure here is
 * something the person can act on and the route's job is to say which.
 */
export async function readImageFromForm(
  form: FormData,
): Promise<{ buf: Buffer } | { error: string }> {
  const file = form.get('file');
  const url = String(form.get('url') ?? '').trim();
  let buf: Buffer;

  if (file && typeof file !== 'string') {
    buf = Buffer.from(await file.arrayBuffer());
  } else if (url) {
    if (!/^https?:\/\//i.test(url)) return { error: 'url must be http(s)' };
    try {
      // Wikimedia and most CDNs reject a bare tool User-Agent, which is the
      // commonest reason a perfectly good URL "doesn't save". Ask the way a
      // browser would.
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'follow',
      });
      if (!res.ok) {
        return {
          error:
            res.status === 403 || res.status === 400
              ? `that host refused the download (${res.status}) — save the image and use "upload a file" instead`
              : `source returned ${res.status}`,
        };
      }
      const type = res.headers.get('content-type') ?? '';
      if (!type.startsWith('image/')) {
        return {
          error: `that link is a ${type || 'page'}, not an image file — open the picture itself and copy its address, or upload the file`,
        };
      }
      buf = Buffer.from(await res.arrayBuffer());
    } catch (e) {
      return { error: `could not fetch: ${(e as Error).message}` };
    }
  } else {
    return { error: 'need a file or a url' };
  }

  if (buf.length < 1000) return { error: 'image too small' };
  if (buf.length > 25_000_000) return { error: 'image too large' };
  return { buf };
}

export function makePhotoStore(dir: string): PhotoStore {
  const photoPath = (id: string) => path.join(dir, `${id}.webp`);

  return {
    dir,
    photoPath,

    has: (id) => exists(photoPath(id)),

    async list() {
      try {
        const files = await readdir(dir);
        return files.filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, ''));
      } catch {
        return []; // nothing uploaded yet
      }
    },

    async remove(id) {
      try {
        await unlink(photoPath(id));
      } catch {
        // already gone
      }
    },

    /**
     * Store a supplied image, as supplied.
     *
     * There used to be a flood-fill background remover here. It was wrong twice
     * over: it mangled photographs shot on anything busier than a plain sweep,
     * and it was destructive — WebP drops the colour under full transparency, so
     * a keyed image cannot be un-keyed afterwards. Pictures that need a cutout
     * should arrive as one; the page frames whatever it is given.
     */
    async ingest(id, input, opts = {}) {
      const save = opts.save !== false;
      if (save) await mkdir(dir, { recursive: true });

      const meta = await sharp(input).metadata();
      const cutout = Boolean(meta.hasAlpha);

      let img = sharp(input).rotate();
      // A supplied cutout usually carries empty margin around the subject;
      // trimming it means the frame fills with food rather than with nothing. A
      // photograph that has a background is left exactly as given.
      if (cutout) img = img.trim({ threshold: 1 });

      const out = await img
        // Cap the long edge and keep the picture's own proportions. Consumers
        // frame it themselves, so squaring here would only add padding for them
        // to crop back off.
        .resize(SIZE, SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 86, alphaQuality: 92 })
        .toBuffer();

      if (save) await writeFile(photoPath(id), out);
      return {
        id,
        cutout,
        // Handed back for the preview so a picture can be seen in place before
        // it is committed, not just in a swatch.
        dataUrl: save ? undefined : `data:image/webp;base64,${out.toString('base64')}`,
        note: cutout
          ? 'transparent cutout — trimmed to the subject, stored as supplied'
          : 'stored exactly as supplied; the frame crops it rather than cutting it out',
      };
    },
  };
}
