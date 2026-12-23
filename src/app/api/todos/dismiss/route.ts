import { NextRequest, NextResponse } from 'next/server';
import { setTodoDismissed } from '@/lib/todos';

/**
 * Set a loose end aside, or put it back.
 *
 * Dismissing records that a gap is deliberate — a syrup written in parts has no
 * servings on purpose. It hides the item and touches nothing else: the recipe,
 * the ingredient and their fields are left exactly as they are.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const key = typeof body.key === 'string' ? body.key.trim() : '';
    if (!key) {
      return NextResponse.json({ error: 'A key is required' }, { status: 400 });
    }
    setTodoDismissed(key, body.dismissed !== false);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error updating to-do dismissal:', error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}
