'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from '@/lib/toast';
import PrivateRecipeLinks from '@/components/PrivateRecipeLinks';

/**
 * Share, in the recipe's action row: a small menu with the two ways a recipe
 * leaves the cookbook.
 *
 * - Print — the recipe sheet, privately (/recipes/<id>/print). The print
 *   dialog is also where a PDF comes from. Nothing is made public.
 * - Send to one person — private links (PrivateRecipeLinks): signed-in only,
 *   one recipient each, 24 hours.
 * - Public link — the panel below, which mints or pulls the /r/ link.
 *
 * They are kept apart on purpose: wanting paper must never be the thing that
 * makes a recipe readable by strangers.
 *
 * The link is minted on demand rather than existing for every recipe, so a
 * recipe nobody has shared has nothing to find. Pulling it is one click, and
 * the next person to open the old link gets the same 404 as a wrong guess.
 */

type Props = { recipeId: string; title: string };

export default function ShareRecipe({ recipeId, title }: Props) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [privateOpen, setPrivateOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Ask only once the panel is opened — the recipe page has enough to fetch.
  useEffect(() => {
    if (!open || loaded) return;
    fetch(`/api/recipes/${recipeId}/share`)
      .then((r) => r.json())
      .then((d) => setToken(d.token ?? null))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [open, loaded, recipeId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // The menu closes on a click anywhere else, or Escape.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const url = token ? `${window.location.origin}/r/${token}` : '';

  const create = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/recipes/${recipeId}/share`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed');
      setToken(data.token);
    } catch {
      toast.error('Could not make a link.');
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await fetch(`/api/recipes/${recipeId}/share`, { method: 'DELETE' });
      setToken(null);
      toast.success('Link pulled. It no longer opens.');
    } catch {
      toast.error('Could not pull the link.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied.');
    } catch {
      toast.error('Copy failed — select the link instead.');
    }
  };

  return (
    <>
      <div ref={menuRef} className="relative">
        <button
          onClick={() => setMenu((m) => !m)}
          aria-haspopup="menu"
          aria-expanded={menu}
          className="tlink text-text-secondary hover:text-text"
        >
          Share
        </button>
        {menu && (
          <div role="menu" className="absolute right-0 top-full mt-2 z-50 w-[250px] bg-white border border-text py-1.5 text-left">
            <Link
              role="menuitem"
              href={`/recipes/${recipeId}/print`}
              onClick={() => setMenu(false)}
              className="block px-4 py-2.5 hover:bg-[#fafafa]"
            >
              <span className="block text-[14px] text-text">Print</span>
              <span className="block text-[11.5px] text-text-secondary mt-0.5">Or save it as a PDF. Stays private.</span>
            </Link>
            <button
              role="menuitem"
              onClick={() => { setMenu(false); setPrivateOpen(true); }}
              className="block w-full text-left px-4 py-2.5 hover:bg-[#fafafa] cursor-pointer"
            >
              <span className="block text-[14px] text-text">Send to one person</span>
              <span className="block text-[11.5px] text-text-secondary mt-0.5">Needs an account here. Lasts 24 hours.</span>
            </button>
            <button
              role="menuitem"
              onClick={() => { setMenu(false); setOpen(true); }}
              className="block w-full text-left px-4 py-2.5 hover:bg-[#fafafa] cursor-pointer"
            >
              <span className="block text-[14px] text-text">Public link</span>
              <span className="block text-[11.5px] text-text-secondary mt-0.5">Anyone with it can read the recipe.</span>
            </button>
          </div>
        )}
      </div>

      {privateOpen && (
        <PrivateRecipeLinks recipeId={recipeId} title={title} onClose={() => setPrivateOpen(false)} />
      )}

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/30 px-4 py-14"
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="w-full max-w-lg bg-white border border-border">
            <div className="flex items-baseline justify-between gap-4 px-5 pt-5 pb-3 border-b border-border">
              <h2 className="text-[19px] tracking-[-0.01em]">Public link</h2>
              <button
                onClick={() => setOpen(false)}
                className="text-[12px] uppercase tracking-[0.12em] text-text-secondary hover:text-text cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="px-5 py-4">
              {!loaded ? (
                <p className="text-[13.5px] text-text-secondary">Checking…</p>
              ) : token ? (
                <>
                  <p className="text-[13.5px] text-text-secondary leading-relaxed mb-3">
                    Anyone with this link can read <strong className="font-normal text-text">{title}</strong>{' '}
                    and print it. They can&apos;t change it, and they can&apos;t see
                    anything else in the cookbook.
                  </p>
                  <div className="flex items-stretch border border-border">
                    <input
                      readOnly
                      value={url}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 px-3 py-2 text-[13px] bg-transparent"
                    />
                    <button
                      onClick={copy}
                      className="px-4 text-[11px] uppercase tracking-[0.12em] border-l border-border text-text hover:bg-text hover:text-white transition-colors cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-4 mt-4">
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[12.5px] text-text-secondary hover:text-text underline underline-offset-4 decoration-1"
                    >
                      Open it
                    </a>
                    <button
                      onClick={revoke}
                      disabled={busy}
                      className="text-[12.5px] text-text-secondary hover:text-text underline underline-offset-4 decoration-1 disabled:opacity-40 cursor-pointer"
                    >
                      Stop sharing
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-[13.5px] text-text-secondary leading-relaxed mb-4">
                    This recipe isn&apos;t shared. A link opens a read-only page —
                    title, picture, ingredients and method, laid out to print — and
                    nothing else in the cookbook.
                  </p>
                  <button
                    onClick={create}
                    disabled={busy}
                    className="px-4 py-2 border border-text text-[13px] text-text hover:bg-text hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {busy ? 'Making…' : 'Make a link'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
