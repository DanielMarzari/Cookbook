import { NextRequest, NextResponse } from 'next/server';
import { getEvent, setDishes } from '@/lib/events/store';
import { getSessionUser } from '@/lib/session';

/** The whole menu at once — see setDishes for why this isn't a diff. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!getEvent(id, user.id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  const dishes = Array.isArray(body?.dishes) ? body.dishes : [];
  return NextResponse.json({ dishes: setDishes(id, dishes) });
}
