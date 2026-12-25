import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSessionUser } from '@/lib/session';
import { GroceryList } from '@/lib/types';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM grocery_lists WHERE owner_id = ? ORDER BY created_at DESC');
    const lists = stmt.all(user.id) as GroceryList[];
    return NextResponse.json(lists);
  } catch (error) {
    console.error('Error fetching grocery lists:', error);
    return NextResponse.json({ error: 'Failed to fetch grocery lists' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return unauthorized();
    const db = getDb();
    const body = await request.json();
    const id = `list_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date().toISOString();

    const stmt = db.prepare(`
      INSERT INTO grocery_lists (id, name, created_at, owner_id)
      VALUES (?, ?, ?, ?)
    `);

    stmt.run(id, body.name || '', now, user.id);
    return NextResponse.json({ id, name: body.name, created_at: now });
  } catch (error) {
    console.error('Error creating grocery list:', error);
    return NextResponse.json({ error: 'Failed to create grocery list' }, { status: 500 });
  }
}
