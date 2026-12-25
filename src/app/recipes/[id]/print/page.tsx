import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSheetRecipeById } from '@/lib/recipe-share';
import { ownsRecipe } from '@/lib/guard';
import RecipeSheet from '@/components/RecipeSheet';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await ownsRecipe(id))) return { title: 'Recipe' };
  const recipe = getSheetRecipeById(id);
  return { title: recipe?.title ?? 'Recipe', robots: { index: false, follow: false } };
}

/**
 * Your own recipe, as the sheet — to print, or to save as a PDF from the
 * print dialog.
 *
 * The same sheet the public link shows, but behind the password and found by
 * id: wanting paper must never be what makes a recipe public, so this reads no
 * share token and mints none. Making a link is its own, deliberate step under
 * Share.
 */
export default async function PrintRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Someone else's id answers exactly as a missing one does.
  if (!(await ownsRecipe(id))) notFound();
  const recipe = getSheetRecipeById(id);
  if (!recipe) notFound();

  return (
    <RecipeSheet
      recipe={recipe}
      above={
        // Rides the share page's .s-save bar, which already leaves the print.
        <div className="s-save">
          <Link href={`/recipes/${id}`}>Back to the recipe</Link>
        </div>
      }
    />
  );
}
