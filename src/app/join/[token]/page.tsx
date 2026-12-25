import JoinForm from '@/components/JoinForm';
import { getInvite, inviteState } from '@/lib/invites';
import { getOwner } from '@/lib/users';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Join · Cookbook',
  // An invitation link is not for a search engine to find.
  robots: { index: false, follow: false },
};

/**
 * Accepting an invitation.
 *
 * This page is outside the password, so it is deliberately thin: it says who
 * invited you and takes a username and a password. It never names the person
 * the invitation was labelled for, never lists what else exists, and says the
 * same thing for a spent link as for a made-up one.
 */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = getInvite(token);
  const state = inviteState(invite);
  const owner = getOwner();
  const host = owner?.display_name || 'The cookbook';

  if (state !== 'open') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-6">
        <div className="w-full max-w-xs">
          <h1 className="text-2xl text-text mb-3">This link has closed</h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            {state === 'accepted'
              ? 'It has already been used to make an account. If that was you, sign in instead.'
              : 'Invitations last two weeks. Ask for a fresh one.'}
          </p>
          <a
            href="/login"
            className="inline-block text-sm text-text underline underline-offset-4 hover:no-underline mt-8"
          >
            Sign in
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-xs">
        <div className="mb-10">
          <h1 className="text-2xl text-text mb-2">{host} invited you</h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            Pick a name and a password and you will have your own kitchen — your recipes, your
            dinners, your grocery lists. Nothing you keep here is shared unless you share it.
          </p>
        </div>

        <JoinForm token={token} />
      </div>
    </div>
  );
}
