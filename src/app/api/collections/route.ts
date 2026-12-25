import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireUser, Unauthorized } from '@/lib/session';
import { Collection } from '@/lib/types';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

/**
 * Cookbooks belong to whoever made them.
 *
 * Open to every account: making a cookbook and collecting recipes into it is
 * ordinary use, and an invited account's cookbooks are as separate from the
 * owner's as their recipes are. The shelf of scanned books on the same page is
 * a different matter and stays with the owner -- see /api/books.
 */
export async function GET() {
  try {
    const user = await requireUser();
    const collections = getDb()
      .prepare('SELECT * FROM collections WHERE owner_id = ? ORDER BY created_at DESC')
      .all(user.id) as Collection[];
    return NextResponse.json(collections);
  } catch (error) {
    if (error instanceof Unauthorized) return unauthorized();
    console.error('Error fetching collections:', error);
    return NextResponse.json({ error: 'Failed to fetch collections' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const db = getDb();
    const body = await request.json();
    const id = `col_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO collections (
        id, name, description, subtitle, image_url, cover_image_url,
        color, auto_filter_field, auto_filter_value, created_at, owner_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      body.name || '',
      body.description || null,
      body.subtitle || null,
      body.image_url || null,
      body.cover_image_url || null,
      body.color || 'bg-amber-100',
      body.auto_filter_field || null,
      body.auto_filter_value || null,
      now,
      // Never from the body: who made it is decided by the cookie.
      user.id
    );

    return NextResponse.json({ id, ...body, created_at: now });
  } catch (error) {
    if (error instanceof Unauthorized) return unauthorized();
    console.error('Error creating collection:', error);
    return NextResponse.json({ error: 'Failed to create collection' }, { status: 500 });
  }
}
