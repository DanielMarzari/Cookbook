import { NextRequest, NextResponse } from 'next/server';
import { requireOwner, Unauthorized } from '@/lib/session';
import {
  createShare,
  listShares,
  revokeShare,
  shareableSubjects,
  subjectName,
  type ShareKind,
} from '@/lib/shares';

function denied(error: unknown) {
  if (error instanceof Unauthorized) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  console.error('Share error:', error);
  return NextResponse.json({ error: 'Something went wrong.' }, { status: 500 });
}

const isKind = (v: unknown): v is ShareKind => v === 'collection' || v === 'source';

export async function GET() {
  try {
    const owner = await requireOwner();
    const shares = listShares(owner.id).map((s) => ({
      ...s,
      name: subjectName(s.kind, s.subject_id) || 'Gone',
    }));
    return NextResponse.json({ shares, subjects: shareableSubjects(owner.id) });
  } catch (error) {
    return denied(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const owner = await requireOwner();
    const body = await request.json().catch(() => ({}));

    if (!isKind(body.kind) || typeof body.subject_id !== 'string' || !body.subject_id) {
      return NextResponse.json({ error: 'Say what to share.' }, { status: 400 });
    }
    if (!subjectName(body.kind, body.subject_id)) {
      return NextResponse.json({ error: 'No such cookbook or source.' }, { status: 404 });
    }

    const share = createShare(body.kind, body.subject_id, owner.id);
    return NextResponse.json({
      share: { ...share, name: subjectName(share.kind, share.subject_id) },
    });
  } catch (error) {
    return denied(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const owner = await requireOwner();
    const body = await request.json().catch(() => ({}));
    const token = typeof body.token === 'string' ? body.token : '';
    if (!token) return NextResponse.json({ error: 'Which share?' }, { status: 400 });

    // Pulling the link does NOT take back what it already handed over. Those
    // copies belong to whoever received them; this only shuts the door.
    revokeShare(token, owner.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return denied(error);
  }
}
