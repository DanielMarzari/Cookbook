'use client';

import { useState } from 'react';

/**
 * "Add to my recipes" on a shared recipe page, for a reader who is signed in.
 *
 * Only ever rendered for an account that can save -- the page leaves it out
 * entirely for a guest, and for the recipe's own author.
 */
export default function SaveSharedRecipe({
  token,
  savedId: initialSavedId,
  endpoint,
}: {
  token: string;
  savedId: string | null;
  /** Where to save. Defaults to the public link's route; a private link passes its own. */
  endpoint?: string;
}) {
  const [savedId, setSavedId] = useState(initialSavedId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (savedId) {
    return (
      <p className="s-save">
        <span>In your recipes</span>
        <a href={`/recipes/${savedId}`}>Open my copy</a>
      </p>
    );
  }

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint ?? `/api/r/${encodeURIComponent(token)}/save`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save that recipe.');
      setSavedId(body.recipeId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that recipe.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <p className="s-save">
      {error ? <span className="s-save-err">{error}</span> : <span>Want to keep this one?</span>}
      <button type="button" onClick={save} disabled={busy}>
        {busy ? 'Adding…' : 'Add to my recipes'}
      </button>
    </p>
  );
}
