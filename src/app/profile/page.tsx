import { redirect } from 'next/navigation';
import ProfileSettings from '@/components/ProfileSettings';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Your account · Cookbook' };

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=%2Fprofile');

  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <header className="mb-12">
        <h1 className="text-3xl text-text mb-2">Your account</h1>
        <p className="text-sm text-text-secondary leading-relaxed max-w-prose">
          {user.role === 'owner'
            ? 'Your own details. Everyone else’s accounts are on the accounts page.'
            : 'Your own details. Your recipes, planner, dinners and lists stay yours.'}
        </p>
      </header>

      <ProfileSettings
        me={{
          id: user.id,
          username: user.username,
          display_name: user.display_name || user.username,
          role: user.role,
        }}
      />
    </div>
  );
}
