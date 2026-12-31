import { NextRequest, NextResponse } from 'next/server';
import { deleteGuest, getEvent, guestsFor, upsertGuest } from '@/lib/events/store';
import { getSessionUser } from '@/lib/session';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!getEvent(id, user.id)) return notFound();
  const body = await request.json().catch(() => ({}));
  // The host's editor names the row it is changing. Without an id this stays
  // the name-matched upsert the invitation uses, so adding somebody who has
  // already replied corrects their row rather than seating them twice.
  const guestId = typeof body?.id === 'string' && body.id ? body.id : undefined;
  const result = upsertGuest(id, body ?? {}, guestId);

  if (!result.ok) {
    if (result.reason === 'missing') return notFound();
    const named = String(body?.name ?? '').trim();
    return NextResponse.json(
      {
        error:
          result.reason === 'duplicate'
            ? `${named} is already at this table.`
            : 'A name is required.',
      },
      { status: 400 },
    );
  }
  return NextResponse.json({ guest: result.guest, guests: guestsFor(id) });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  // This check was missing before accounts existed, when every guest list was
  // the same person's. It is the dinner that is owned; the guest is reached
  // through it, so the dinner is what has to be yours.
  if (!getEvent(id, user.id)) return notFound();
  const guestId = new URL(request.url).searchParams.get('guest');
  if (!guestId) return NextResponse.json({ error: 'Which guest?' }, { status: 400 });
  if (!deleteGuest(id, guestId)) return notFound();
  return NextResponse.json({ guests: guestsFor(id) });
}
