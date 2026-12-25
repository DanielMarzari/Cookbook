import { NextRequest, NextResponse } from 'next/server';
import { deleteEvent, dishesFor, getEvent, guestsFor, updateEvent } from '@/lib/events/store';
import { getSessionUser } from '@/lib/session';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 });

export async function GET(_r: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  // getEvent is owner-scoped, so somebody else's dinner is simply not there —
  // the dishes and the guest list below are never reached for it.
  const event = getEvent(id, user.id);
  if (!event) return notFound();
  return NextResponse.json({ event, dishes: dishesFor(id), guests: guestsFor(id) });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const event = updateEvent(id, body ?? {}, user.id);
  if (!event) return notFound();
  return NextResponse.json({ event });
}

export async function DELETE(_r: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  // Say 404 rather than a cheerful ok: a delete that deleted nothing did not
  // succeed, and every other route here answers the same way for a thing that
  // is not yours.
  if (!deleteEvent(id, user.id)) return notFound();
  return NextResponse.json({ ok: true });
}
