import { redirect } from 'next/navigation';
import AccountsManager from '@/components/AccountsManager';
import { listInvites } from '@/lib/invites';
import { getSessionUser } from '@/lib/session';
import { listUsers } from '@/lib/users';
import { listShares, shareableSubjects, subjectName } from '@/lib/shares';
import { listContributors } from '@/lib/contributors';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Accounts · Cookbook' };

export default async function AccountsPage() {
  // The proxy already turns a member away at the edge; this is the same rule
  // stated where the data actually is, so the page is safe on its own terms and
  // not only because something upstream was configured correctly.
  const user = await getSessionUser();
  if (!user || user.role !== 'owner') redirect('/');

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <header className="mb-12">
        <h1 className="text-3xl text-text mb-2">Accounts</h1>
        <p className="text-sm text-text-secondary leading-relaxed max-w-prose">
          Everyone who can sign in. An invited account gets its own recipes, planner, dinners,
          charcuterie boards and grocery lists — separate from yours, and from each other&rsquo;s.
          The ingredient library, the flavour work and the canon stay here with you.
        </p>
      </header>

      <AccountsManager
        accounts={listUsers()}
        contributors={listContributors(user.id)}
        invites={listInvites()}
        subjects={shareableSubjects(user.id)}
        shares={listShares(user.id).map((sh) => ({
          ...sh,
          name: subjectName(sh.kind, sh.subject_id) || 'Gone',
        }))}
      />
    </div>
  );
}
