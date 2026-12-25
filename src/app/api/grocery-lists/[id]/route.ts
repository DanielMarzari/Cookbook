import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUser } from '@/lib/session';
import { GroceryList } from '@/lib/types';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const notFound = () => NextResponse.json({ error: 'Grocery list not found' }, { status: 404 });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM grocery_lists WHERE id = ? AND owner_id = ?');
    const list = stmt.get(id, user.id) as GroceryList | undefined;
    if (!list) return notFound();
    return NextResponse.json(list);
  } catch (error) {
    console.error('Error fetching grocery list:', error);
    return NextResponse.json({ error: 'Failed to fetch grocery list' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const body = await request.json();
    const stmt = db.prepare(
      'UPDATE grocery_lists SET name = COALESCE(?, name) WHERE id = ? AND owner_id = ?'
    );
    const result = stmt.run(body.name || null, id, user.id);
    if (result.changes === 0) return notFound();
    const getStmt = db.prepare('SELECT * FROM grocery_lists WHERE id = ? AND owner_id = ?');
    return NextResponse.json(getStmt.get(id, user.id));
  } catch (error) {
    console.error('Error updating grocery list:', error);
    return NextResponse.json({ error: 'Failed to update grocery list' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    // Check the list is yours BEFORE deleting its items — the items are
    // reached through the list, so deleting them first would empty somebody
    // else's list even though the list row itself survived the owner clause.
    const mine = db.prepare('SELECT id FROM grocery_lists WHERE id = ? AND owner_id = ?').get(id, user.id);
    if (!mine) return notFound();

    db.prepare('DELETE FROM grocery_list_items WHERE list_id = ?').run(id);
    db.prepare('DELETE FROM grocery_lists WHERE id = ? AND owner_id = ?').run(id, user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting grocery list:', error);
    return NextResponse.json({ error: 'Failed to delete grocery list' }, { status: 500 });
  }
}
