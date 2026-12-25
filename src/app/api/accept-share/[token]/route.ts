import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/session';
import { copyShareInto, getShare, recordAcceptance } from '@/lib/shares';

/**
 * Take the copy.
 *
 * Requires an account — this is not a public page. A share is something handed
 * to somebody who is already in the house; the invitation is what gets them
 * through the door, and the two are deliberately separate links.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { token } = await params;
    const share = getShare(token);
    if (!share) return NextResponse.json({ error: 'This link has closed.' }, { status: 404 });

    if (share.created_by === user.id) {
      return NextResponse.json(
        { error: 'These are already yours — this link is for somebody else.' },
        { status: 400 }
      );
    }

    const result = copyShareInto(share, user.id);
    // Remembered, so recipes added to this cookbook later reach them too
    // without the link having to be sent again.
    recordAcceptance(token, user.id);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Share accept error:', error);
    return NextResponse.json({ error: 'Could not copy those recipes.' }, { status: 500 });
  }
}
