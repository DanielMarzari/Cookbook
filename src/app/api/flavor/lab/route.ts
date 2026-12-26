import { getDb } from '@/lib/db';
import { ahnByName, mergedProfile, plateHarmony, plateComplement, plateAffinity, dishScore, platePairStats, classifyCuisine } from '@/lib/flavor';

interface Ing { id: number; name: string }

// The Bench: merge a build into one combined wheel, score its cohesion (HARMONY)
// and aroma AFFINITY, and suggest what to add next by EITHER metric — listing only
// ingredients that would actually improve the chosen score.
// POST { ids: number[] }  (note_ingredients ids)
export async function POST(request: Request) {
  try {
    const db = getDb();
    const body = await request.json().catch(() => ({}));
    const ids: number[] = Array.isArray(body.ids) ? body.ids.map((n: unknown) => parseInt(String(n), 10)).filter(Boolean) : [];
    if (ids.length === 0) return Response.json({ error: 'No ingredients' }, { status: 400 });

    const members = ids
      .map((id) => db.prepare('SELECT id, name FROM note_ingredients WHERE id = ?').get(id) as Ing | undefined)
      .filter(Boolean) as Ing[];
    if (members.length === 0) return Response.json({ error: 'No valid ingredients' }, { status: 400 });

    const merged = mergedProfile(db, members.map((m) => m.id));
    const { harmony, pairs } = plateHarmony(db, members);
    const complement = plateComplement(db, members);
    const affinity = plateAffinity(db, members, new Map());
    const inNetwork = members.filter((m) => ahnByName(db, m.name)).length;
    // Only the plate's own pair stats here. Scoring the candidates that could
    // join it costs ~30x everything else on this route put together, and it
    // blocks the event loop while it runs, so it lives at /api/flavor/next-adds
    // where it can be abandoned when you navigate away.
    const stats = platePairStats(db, members);
    // The score also reads the plate's WEAKEST pair, so one bad pairing can't be
    // averaged away by a few agreeable ones.
    const score = dishScore({ harmony, complement, affinity, minHarmony: stats.minHarmony, minComplement: stats.minComplement, provenPct: stats.provenPct });
    // The cuisine read used to be narrowed to ingredients the add-next engine had
    // vetted. Without that list here it goes on the plate alone, which is the
    // honest input anyway: what this plate is, not what it could become.
    const cuisine = classifyCuisine(members.map((m) => m.name), new Map());

    return Response.json({
      members: members.map((m) => ({ id: m.id, name: m.name })),
      inNetwork,
      merged,
      harmony,
      complement,
      affinity,
      score,
      minHarmony: stats.minHarmony,
      minComplement: stats.minComplement,
      provenPct: stats.provenPct,
      cuisine,
      tightestPairs: pairs.slice(0, 3),
    });
  } catch (error) {
    console.error('Lab error:', error);
    return Response.json({ error: 'Failed to run lab' }, { status: 500 });
  }
}
