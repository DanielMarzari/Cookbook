import { NextResponse } from 'next/server';
import { listContributors, setContributorHidden } from '@/lib/contributors';
import { getSessionUser } from '@/lib/session';
import { getUserById } from '@/lib/users';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

/** Everyone who could send you a version, and whether you are showing them. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return NextResponse.json({ contributors: listContributors(user.id) });
}

/**
 * Show or hide one person's contributions.
 *
 * Scoped to the caller in both directions: you choose what you see, and there
 * is no way through here to change what anybody else sees. The id has to name
 * a real account and cannot be your own.
 */
export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await request.json().catch(() => null);
  const contributorId = body?.contributor_id;
  const hidden = body?.hidden;

  if (typeof contributorId !== 'string' || typeof hidden !== 'boolean') {
    return NextResponse.json({ error: 'Need contributor_id and hidden.' }, { status: 400 });
  }
  if (contributorId === user.id) {
    return NextResponse.json({ error: 'You cannot hide yourself.' }, { status: 400 });
  }
  if (!getUserById(contributorId)) {
    return NextResponse.json({ error: 'No such account.' }, { status: 404 });
  }

  setContributorHidden(user.id, contributorId, hidden);
  return NextResponse.json({ ok: true, contributors: listContributors(user.id) });
}
