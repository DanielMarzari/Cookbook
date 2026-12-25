import { NextRequest, NextResponse } from 'next/server';
import { ensureShareToken, getShareToken, revokeShareToken } from '@/lib/recipe-share';
import { denyUnlessMine } from '@/lib/guard';

/**
 * The share link's switch. Behind the password, like everything else under
 * /api/recipes — only the page it points at is public.
 *
 * GET tells you whether a link exists, POST mints one (and is idempotent, so
 * pressing share twice hands back the same link rather than orphaning the one
 * already sent), DELETE pulls it.
 */

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const denied = await denyUnlessMine(id);
  if (denied) return denied;
  return NextResponse.json({ token: getShareToken(id) });
}

export async function POST(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const denied = await denyUnlessMine(id);
  if (denied) return denied;
  const token = ensureShareToken(id);
  if (!token) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ token });
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const denied = await denyUnlessMine(id);
  if (denied) return denied;
  revokeShareToken(id);
  return NextResponse.json({ ok: true });
}
