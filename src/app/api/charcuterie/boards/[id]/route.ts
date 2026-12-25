import { deleteBoard, getBoard } from '@/lib/charcuterie/store';
import { getSessionUser } from '@/lib/session';

const unauthorized = () => Response.json({ error: 'Unauthorized' }, { status: 401 });


export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  const board = getBoard(id, user.id);
  if (!board) return Response.json({ error: 'Not found' }, { status: 404 });
  return Response.json({ board });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!deleteBoard(id, user.id)) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  return Response.json({ ok: true });
}
