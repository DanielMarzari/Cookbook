import { NextRequest, NextResponse } from 'next/server';
import { createEvent, listEvents } from '@/lib/events/store';
import { getSessionUser } from '@/lib/session';

// A function, not a shared constant: a Response body can be read once, so one
// module-level instance would be spent after the first request that used it.
const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return NextResponse.json({ events: listEvents(user.id) });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const event = createEvent(body ?? {}, user.id);
  return NextResponse.json({ event }, { status: 201 });
}
