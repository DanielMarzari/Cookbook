import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/session';
import { denyUnlessMine } from '@/lib/guard';
import { createInvite, liveInvites, revokeInvite } from '@/lib/recipe-invite';

/**
 * Private links for one recipe — each for one person with an account, each
 * good for 24 hours. See src/lib/recipe-invite.ts.
 *
 * GET lists the ones still open, POST makes a new one (every press is a new
 * link, since each is for one recipient), DELETE ?token= pulls one early.
 */

type Params = { params: Promise<{ id: string }> };

const shape = (i: { token: string; expires_at: string; claimed_name?: string | null }) => ({
  token: i.token,
  expiresAt: i.expires_at,
  claimedBy: i.claimed_name ?? null,
});

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const denied = await denyUnlessMine(id);
  if (denied) return denied;
  return NextResponse.json({ links: liveInvites(id).map(shape) });
}

export async function POST(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const denied = await denyUnlessMine(id);
  if (denied) return denied;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const invite = createInvite(id, user.id);
  if (!invite) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(shape(invite));
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const denied = await denyUnlessMine(id);
  if (denied) return denied;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const token = request.nextUrl.searchParams.get('token');
  if (token) revokeInvite(token, user.id);
  return NextResponse.json({ ok: true });
}
