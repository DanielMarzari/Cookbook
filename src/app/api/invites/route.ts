import { NextRequest, NextResponse } from 'next/server';
import { createInvite, listInvites, revokeInvite } from '@/lib/invites';
import { requireOwner, Unauthorized } from '@/lib/session';

function denied(error: unknown) {
  if (error instanceof Unauthorized) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  console.error('Invite error:', error);
  return NextResponse.json({ error: 'Something went wrong.' }, { status: 500 });
}

export async function GET() {
  try {
    await requireOwner();
    return NextResponse.json({ invites: listInvites() });
  } catch (error) {
    return denied(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const owner = await requireOwner();
    const body = await request.json().catch(() => ({}));
    const label = typeof body.label === 'string' ? body.label : null;

    const invite = createInvite({ label, role: 'member', createdBy: owner.id });
    return NextResponse.json({ invite });
  } catch (error) {
    return denied(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireOwner();
    const body = await request.json().catch(() => ({}));
    const token = typeof body.token === 'string' ? body.token : '';
    if (!token) return NextResponse.json({ error: 'Which invitation?' }, { status: 400 });

    revokeInvite(token);
    return NextResponse.json({ success: true });
  } catch (error) {
    return denied(error);
  }
}
