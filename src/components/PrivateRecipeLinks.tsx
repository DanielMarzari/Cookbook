'use client';

import { useEffect, useState } from 'react';
import { toast } from '@/lib/toast';

/**
 * "Send to one person" — private links for a recipe.
 *
 * Each link is for one person with an account here, and lasts 24 hours. It
 * opens only for someone signed in; the first account to add the recipe claims
 * it, and after that nobody else can use it. So every press makes a new link
 * (one per recipient), and the list shows which are still open and who took
 * each. See src/lib/recipe-invite.ts.
 */

type Link = { token: string; expiresAt: string; claimedBy: string | null };

function closesIn(expiresAt: string): string {
  const mins = Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 60000));
  if (mins < 60) return `${mins} min left`;
  return `${Math.round(mins / 60)} h left`;
}

export default function PrivateRecipeLinks({
  recipeId,
  title,
  onClose,
}: {
  recipeId: string;
  title: string;
  onClose: () => void;
}) {
  const [links, setLinks] = useState<Link[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/recipes/${recipeId}/private-link`)
      .then((r) => r.json())
      .then((d) => setLinks(d.links ?? []))
      .catch(() => setLinks([]));
  }, [recipeId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const urlFor = (token: string) => `${window.location.origin}/p/${token}`;

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(urlFor(token));
      toast.success('Link copied.');
    } catch {
      toast.error('Copy failed — select the link instead.');
    }
  };

  const make = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/recipes/${recipeId}/private-link`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed');
      setLinks((ls) => [data as Link, ...(ls ?? [])]);
      // Most of the time the next thing is pasting it into a message.
      navigator.clipboard?.writeText(urlFor(data.token)).then(
        () => toast.success('Private link made and copied.'),
        () => {}
      );
    } catch {
      toast.error('Could not make a link.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (token: string) => {
    try {
      await fetch(`/api/recipes/${recipeId}/private-link?token=${encodeURIComponent(token)}`, { method: 'DELETE' });
      setLinks((ls) => (ls ?? []).filter((l) => l.token !== token));
      toast.success('Link cancelled. It no longer opens.');
    } catch {
      toast.error('Could not cancel the link.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/30 px-4 py-14"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-lg bg-white border border-border">
        <div className="flex items-baseline justify-between gap-4 px-5 pt-5 pb-3 border-b border-border">
          <h2 className="text-[19px] tracking-[-0.01em]">Send to one person</h2>
          <button
            onClick={onClose}
            className="text-[12px] uppercase tracking-[0.12em] text-text-secondary hover:text-text cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="px-5 py-4">
          <p className="text-[13.5px] text-text-secondary leading-relaxed mb-4">
            A private link to <strong className="font-normal text-text">{title}</strong>. It only opens for
            someone signed in to the cookbook, and the first person to add it to their recipes is the only one
            who can use it. It stops working after 24 hours.
          </p>

          <button
            onClick={make}
            disabled={busy}
            className="px-4 py-2 border border-text text-[13px] text-text hover:bg-text hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            {busy ? 'Making…' : 'Make a private link'}
          </button>

          {links && links.length > 0 && (
            <ul className="mt-5 border-t border-border">
              {links.map((l) => (
                <li key={l.token} className="py-3 border-b border-border">
                  <div className="flex items-stretch border border-border">
                    <input
                      readOnly
                      value={urlFor(l.token)}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 px-3 py-2 text-[13px] bg-transparent"
                    />
                    <button
                      onClick={() => copy(l.token)}
                      className="px-4 text-[11px] uppercase tracking-[0.12em] border-l border-border text-text hover:bg-text hover:text-white transition-colors cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-4 mt-2 text-[12px] text-text-secondary">
                    <span>
                      {l.claimedBy ? <>Added by <span className="text-text">{l.claimedBy}</span></> : 'Not added yet'}
                      {' · '}
                      {closesIn(l.expiresAt)}
                    </span>
                    <button
                      onClick={() => cancel(l.token)}
                      className="underline underline-offset-4 decoration-1 hover:text-text cursor-pointer"
                    >
                      Cancel link
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
