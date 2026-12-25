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
  const guest = upsertGuest(id, body ?? {});
  if (!guest) return NextResponse.json({ error: 'A name is required' }, { status: 400 });
  return NextResponse.json({ guest, guests: guestsFor(id) });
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
  deleteGuest(id, guestId);
  return NextResponse.json({ guests: guestsFor(id) });
}
