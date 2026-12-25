import type { ReactNode } from 'react';
import type { SharedRecipe } from '@/lib/recipe-share';
import { formatQuantity } from '@/lib/units';
import '@/app/r/[token]/print.css';

/* Where the sheet says it came from. Hard-coded rather than read off the
   request: a printout handed to someone should name the cookbook's home, not
   whichever host happened to serve it — localhost, an IP, a preview URL. */
const COOKBOOK_HOME = 'cookbook.danmarzari.com';

/** Keep rows in the order they were entered, grouped by the section they name. */
function grouped<T extends { section?: string | null }>(rows: T[]) {
  const out: { name: string; rows: T[] }[] = [];
  for (const row of rows) {
    const name = row.section || '';
    const last = out[out.length - 1];
    if (last && last.name === name) last.rows.push(row);
    else out.push({ name, rows: [row] });
  }
  return out;
}

const time = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;

function facts(recipe: SharedRecipe) {
  return [
    ['Prep', recipe.prep_time_minutes ? time(recipe.prep_time_minutes) : ''],
    ['Cook', recipe.cook_time_minutes ? time(recipe.cook_time_minutes) : ''],
    ['Serves', recipe.servings ? String(recipe.servings) : ''],
    ['Difficulty', recipe.difficulty ?? ''],
  ].filter(([, v]) => v);
}

/**
 * The recipe sheet — one layout for screen and paper, and the only one.
 *
 * Two pages show it: the public link (/r/<token>) and the owner's own
 * printout (/recipes/<id>/print). It lives here so the two can never drift;
 * the look itself is print.css beside the share page.
 *
 * `above` sits over the sheet and is left out of the print by the page that
 * passes it (the share page's "Add to my recipes", the printout's way back).
 */
export default function RecipeSheet({ recipe, above }: { recipe: SharedRecipe; above?: ReactNode }) {
  const ingredientGroups = grouped(recipe.ingredients);
  const stepGroups = grouped(recipe.instructions);
  const meta = facts(recipe);
  // The sheet is signed with where it lives and which cookbook it belongs to —
  // not with the recipe's source, which is the cook's business, not the reader's.
  const cookbook = recipe.collections.join(' · ');

  return (
    <div className="sheet-wrap">
      {above}
      <article className="sheet">
        <header className="s-head">
          {recipe.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="s-photo" src={recipe.image_url} alt={recipe.title} />
          ) : null}
          <div className="s-band">
            <h1>{recipe.title}</h1>
            {recipe.description ? <p className="s-desc">{recipe.description}</p> : null}
            {meta.length > 0 && (
              <p className="s-meta">
                {meta.map(([k, v], i) => (
                  <span key={k}>
                    {i > 0 && <i>·</i>}
                    <b>{k}</b> {v}
                  </span>
                ))}
              </p>
            )}
          </div>
        </header>

        <div className="s-body">
          <aside className="s-ing">
            <h2>Ingredients</h2>
            <div className="s-ing-inner">
              {ingredientGroups.map((section, gi) => (
                <div key={`${section.name}-${gi}`}>
                  {section.name ? <h3 className="s-section">{section.name}</h3> : null}
                  <ul className="s-ing-list">
                    {section.rows.map((item, i) => (
                      <li key={`${item.name}-${i}`}>
                        <span className="amt">
                          {item.quantity ? formatQuantity(item.quantity, item.unit) : ''}
                        </span>
                        <span className="nm">
                          {item.name}
                          {item.notes ? <em>, {item.notes}</em> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </aside>

          <section className="s-method">
            <h2>Method</h2>
            {stepGroups.map((section, gi) => (
              <div key={`${section.name}-${gi}`}>
                {section.name ? <h3 className="s-section">{section.name}</h3> : null}
                <ol className="s-steps">
                  {section.rows.map((step) => (
                    <li key={step.step_number}>
                      <span className="n">{step.step_number}</span>
                      <p>{step.text}</p>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {recipe.notes ? (
              <div className="s-notes">
                <h3 className="s-section">Notes</h3>
                <p>{recipe.notes}</p>
              </div>
            ) : null}
          </section>
        </div>

        <footer className="s-foot">
          <span className="s-origin">
            <b>{COOKBOOK_HOME}</b>
            {cookbook ? (
              <>
                <i>|</i>
                {cookbook}
              </>
            ) : null}
          </span>
          {/* The one control on the sheet itself is the one that turns the
              page into paper. It takes itself out of the print. */}
          <PrintButton />
        </footer>
      </article>
    </div>
  );
}

function PrintButton() {
  return (
    <form action="" className="s-print">
      <button type="button" formAction="" data-print-trigger>
        Print
      </button>
      <script
        dangerouslySetInnerHTML={{
          __html:
            "document.currentScript.parentElement.querySelector('[data-print-trigger]')" +
            ".addEventListener('click',function(){window.print()})",
        }}
      />
    </form>
  );
}
