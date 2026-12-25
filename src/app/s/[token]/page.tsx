import { redirect } from 'next/navigation';
import AcceptShare from '@/components/AcceptShare';
import { getDb } from '@/lib/db';
import { getSessionUser } from '@/lib/session';
import { getShare, recipeIdsFor, subjectName } from '@/lib/shares';
import { getUserById } from '@/lib/users';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Shared recipes · Cookbook',
  robots: { index: false, follow: false },
};

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  // Signed in or nothing: a share is handed to somebody already in the house.
  // The proxy sends them to sign in and brings them back here afterwards.
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/s/${token}`)}`);

  const share = getShare(token);

  if (!share) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24">
        <h1 className="text-2xl text-text mb-3">This link has closed</h1>
        <p className="text-sm text-text-secondary leading-relaxed">
          It was either pulled or never existed. Anything it handed over before is still yours.
        </p>
        <a href="/" className="inline-block text-sm text-text underline underline-offset-4 hover:no-underline mt-8">
          Open my recipes
        </a>
      </div>
    );
  }

  const owner = share.created_by ? getUserById(share.created_by) : null;
  const from = owner?.display_name || owner?.username || 'Somebody';
  const subject = subjectName(share.kind, share.subject_id) || 'some recipes';
  const ids = share.created_by ? recipeIdsFor(share.kind, share.subject_id, share.created_by) : [];

  // How much of this they already took, so the page can say "3 would be new"
  // rather than offering all fourteen again.
  const alreadyHave = ids.length
    ? (
        getDb()
          .prepare(
            `SELECT COUNT(*) AS n FROM recipes
              WHERE owner_id = ? AND origin_recipe_id IN (${ids.map(() => '?').join(',')})`
          )
          .get(user.id, ...ids) as { n: number }
      ).n
    : 0;

  if (share.created_by === user.id) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24">
        <h1 className="text-2xl text-text mb-3">This is your own link</h1>
        <p className="text-sm text-text-secondary leading-relaxed">
          {subject} — {ids.length} recipe{ids.length === 1 ? '' : 's'}. Send it to whoever you
          meant to; opening it yourself does nothing.
        </p>
        <a href="/accounts" className="inline-block text-sm text-text underline underline-offset-4 hover:no-underline mt-8">
          Back to accounts
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-6 py-24">
      <AcceptShare
        token={token}
        subject={subject}
        count={ids.length}
        alreadyHave={alreadyHave}
        from={from}
      />
    </div>
  );
}
