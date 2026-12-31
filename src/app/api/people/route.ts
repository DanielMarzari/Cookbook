import { NextRequest, NextResponse } from 'next/server';
import { deletePerson, listPeople, upsertPerson } from '@/lib/events/store';
import { getSessionUser } from '@/lib/session';

/**
 * The guest book.
 *
 * Every route reads the owner off the session and never off the body, so one
 * account cannot write into another's book by naming an id — the id is only
 * ever used together with the owner, in a single WHERE.
 */

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return NextResponse.json({ people: listPeople(user.id) });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const id = typeof body?.id === 'string' && body.id ? body.id : undefined;

  const result = upsertPerson(body ?? {}, user.id, id);
  if (!result.ok) {
    if (result.reason === 'missing') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const named = String(body?.name ?? '').trim();
    return NextResponse.json(
      {
        error:
          result.reason === 'duplicate'
            ? `${named} is already in the book — open that entry instead.`
            : 'A name is required.',
      },
      { status: 400 },
    );
  }
  return NextResponse.json({ person: result.person, people: listPeople(user.id) });
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const id = new URL(request.url).searchParams.get('person');
  if (!id) return NextResponse.json({ error: 'Which person?' }, { status: 400 });
  if (!deletePerson(id, user.id)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json({ people: listPeople(user.id) });
}
