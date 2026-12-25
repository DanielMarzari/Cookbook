import { notFound } from 'next/navigation';
import { getSharedRecipe, shareStanding } from '@/lib/recipe-share';
import { getSessionUser } from '@/lib/session';
import SaveSharedRecipe from '@/components/SaveSharedRecipe';
import RecipeSheet from '@/components/RecipeSheet';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const recipe = getSharedRecipe(token);
  if (!recipe) return { title: 'Recipe' };
  return {
    title: recipe.title,
    description: recipe.description,
    // A shared link is forwarded between people. It is not something to hand to
    // a search engine.
    robots: { index: false, follow: false },
  };
}

/**
 * The shared recipe. Outside the site password — see src/proxy.ts.
 *
 * Read straight from the database rather than through an API: this is a server
 * component on the same box, and no API needs to exist for a page that only
 * reads. The same markup is what prints — the sheet (RecipeSheet) is this page
 * with the furniture taken away, and the owner's own printout uses it too.
 */
export default async function SharedRecipePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const recipe = getSharedRecipe(token);
  // A wrong guess and a revoked link answer the same way, which tells a guesser
  // nothing about whether they were close.
  if (!recipe) notFound();

  // A reader who is signed in may keep a copy; a guest sees the page exactly
  // as before, with nothing that hints at an account. The author sees nothing
  // either -- it is already theirs.
  const viewer = await getSessionUser();
  const standing = viewer ? shareStanding(token, viewer.id) : null;
  const canSave = standing && standing.kind !== 'own';

  return (
    <RecipeSheet
      recipe={recipe}
      above={
        canSave ? (
          <SaveSharedRecipe token={token} savedId={standing.kind === 'saved' ? standing.recipeId : null} />
        ) : null
      }
    />
  );
}
