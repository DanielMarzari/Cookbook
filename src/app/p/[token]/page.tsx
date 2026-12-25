import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { openInvite } from '@/lib/recipe-invite';
import { getSheetRecipeById } from '@/lib/recipe-share';
import RecipeSheet from '@/components/RecipeSheet';
import SaveSharedRecipe from '@/components/SaveSharedRecipe';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'A recipe for you · Cookbook',
  robots: { index: false, follow: false },
};

/** "closes in 23 hours" — relative, so the server's timezone never shows. */
function closesIn(expiresAt: string): string {
  const mins = Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 60000));
  if (mins < 60) return `closes in ${mins} minute${mins === 1 ? '' : 's'}`;
  const h = Math.round(mins / 60);
  return `closes in ${h} hour${h === 1 ? '' : 's'}`;
}

/**
 * A recipe sent privately to one person. See src/lib/recipe-invite.ts.
 *
 * Unlike /r/, this is not exempt from sign-in: the proxy sends anyone without
 * a session to log in and brings them back. The first account to add the
 * recipe claims the link; for everyone else, and once it runs out, it is
 * simply closed. Viewing claims nothing.
 */
export default async function PrivateRecipePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/p/${token}`)}`);

  const standing = openInvite(token, user.id);
  const recipe = standing.kind === 'closed' ? null : getSheetRecipeById(standing.recipeId);

  if (standing.kind === 'closed' || !recipe) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24">
        <h1 className="text-2xl text-text mb-3">This link has closed</h1>
        <p className="text-sm text-text-secondary leading-relaxed">
          Private recipe links work for one person and last a day. Ask whoever sent it for a new one.
          Anything you already added is still in your recipes.
        </p>
        <Link href="/" className="inline-block text-sm text-text underline underline-offset-4 hover:no-underline mt-8">
          Open my recipes
        </Link>
      </div>
    );
  }

  const above =
    standing.kind === 'own' ? (
      <p className="s-save">
        <span>
          Your private link — the first person with an account to add it gets it. It {closesIn(standing.expiresAt)}.
        </span>
        <a href={`/recipes/${standing.recipeId}`}>Back to the recipe</a>
      </p>
    ) : (
      <>
        <p className="s-save">
          <span>
            Sent to you by {standing.from} · this link {closesIn(standing.expiresAt)}
          </span>
        </p>
        <SaveSharedRecipe token={token} savedId={standing.savedId} endpoint={`/api/p/${encodeURIComponent(token)}/save`} />
      </>
    );

  return <RecipeSheet recipe={recipe} above={above} />;
}
