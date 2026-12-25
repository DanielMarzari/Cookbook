import { NextResponse } from 'next/server';
import { requireOwner, Unauthorized } from '@/lib/session';
import { deleteUser, getUserById } from '@/lib/users';

/**
 * Close an account.
 *
 * What it does NOT do is delete what that account made. Their recipes stay in
 * the database, orphaned but intact, because "remove Tori's access" and "burn
 * everything Tori wrote" are different requests and only one of them was made.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireOwner();
    const { id } = await params;

    if (id === owner.id) {
      return NextResponse.json({ error: 'You cannot close your own account.' }, { status: 400 });
    }

    const user = getUserById(id);
    if (!user) return NextResponse.json({ error: 'No such account.' }, { status: 404 });
    if (user.role === 'owner') {
      return NextResponse.json({ error: 'The owner account cannot be closed.' }, { status: 400 });
    }

    deleteUser(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Account delete error:', error);
    return NextResponse.json({ error: 'Something went wrong.' }, { status: 500 });
  }
}
