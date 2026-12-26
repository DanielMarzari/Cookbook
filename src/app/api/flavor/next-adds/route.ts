import { getDb } from '@/lib/db';
import { nextAddOptions, platePairStats } from '@/lib/flavor';

interface Ing { id: number; name: string }

/**
 * What to add to this plate next, ranked by harmony, complement and affinity.
 *
 * Split off from /api/flavor/lab because it is slow in a way that used to be
 * everyone's problem. Scoring a few hundred candidates against the plate takes
 * roughly three quarters of a second, and `better-sqlite3` is synchronous, so
 * Node serves nothing else for that whole time. Opening the Flavor Lab fired
 * one of these automatically and the next page you clicked sat behind it.
 *
 * Two things fix that. The work now runs on its own request, so the Bench's
 * numbers are not held hostage to it. And it watches `request.signal`: close
 * the tab, navigate away, or change the plate, and the scoring stops partway
 * instead of finishing into a response nobody will read.
 *
 * POST { ids: number[] }  (note_ingredients ids)
 */
export async function POST(request: Request) {
  try {
    const db = getDb();
    const body = await request.json().catch(() => ({}));
    const ids: number[] = Array.isArray(body.ids)
      ? body.ids.map((n: unknown) => parseInt(String(n), 10)).filter(Boolean)
      : [];
    if (ids.length === 0) return Response.json({ error: 'No ingredients' }, { status: 400 });

    const members = ids
      .map((id) => db.prepare('SELECT id, name FROM note_ingredients WHERE id = ?').get(id) as Ing | undefined)
      .filter(Boolean) as Ing[];
    if (members.length === 0) return Response.json({ error: 'No valid ingredients' }, { status: 400 });

    // Cheap: a few milliseconds. Recomputed rather than passed in from the client,
    // because a client-supplied plate stat is a client-supplied score.
    const stats = platePairStats(db, members);
    const opts = await nextAddOptions(db, members, stats, request.signal);

    // Nobody is waiting for this any more. Saying so beats a 200 with half a list
    // that the client cannot tell apart from a genuinely short one.
    if (opts.aborted) return new Response(null, { status: 499 });

    return Response.json({
      harmonyAdds: opts.harmonyAdds,
      complementAdds: opts.complementAdds,
      affinityAdds: opts.affinityAdds,
    });
  } catch (error) {
    console.error('Next-adds error:', error);
    return Response.json({ error: 'Failed to score candidates' }, { status: 500 });
  }
}
