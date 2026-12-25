import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/session';
import { saveSharedRecipe } from '@/lib/recipe-share';

/**
 * Save a shared recipe into your own library.
 *
 * The page at /r/<token> is open to anyone with the link; this is not. Only
 * somebody signed in has a library to save into, so the proxy's sign-in rule
 * applies here as it does to every other API.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { token } = await params;
    const result = saveSharedRecipe(token, user.id);
    if ('error' in result) {
      return result.error === 'own'
        ? NextResponse.json({ error: 'This one is already yours.' }, { status: 400 })
        : NextResponse.json({ error: 'This link has closed.' }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error('Save shared recipe error:', error);
    return NextResponse.json({ error: 'Could not save that recipe.' }, { status: 500 });
  }
}
