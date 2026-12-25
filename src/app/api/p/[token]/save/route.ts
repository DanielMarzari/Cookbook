import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/session';
import { saveInvite } from '@/lib/recipe-invite';

/** Add a privately sent recipe to your own library. Signed in only, like the page. */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { token } = await params;
    const result = saveInvite(token, user.id);
    if ('error' in result) {
      return result.error === 'own'
        ? NextResponse.json({ error: 'This one is already yours.' }, { status: 400 })
        : NextResponse.json({ error: 'This link has closed.' }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error('Save private recipe error:', error);
    return NextResponse.json({ error: 'Could not save that recipe.' }, { status: 500 });
  }
}
