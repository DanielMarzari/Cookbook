'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Invite } from '@/lib/invites';
import type { Share, ShareSubject } from '@/lib/shares';
import type { User } from '@/lib/users';

type NamedShare = Share & { name: string };

function when(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

function daysLeft(iso: string | null): string {
  if (!iso) return '';
  const ms = Date.parse(iso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 'expired';
  const days = Math.ceil(ms / (24 * 60 * 60 * 1000));
  return days === 1 ? 'expires tomorrow' : `expires in ${days} days`;
}

export default function AccountsManager({
  accounts: initialAccounts,
  invites: initialInvites,
  subjects,
  shares: initialShares,
}: {
  accounts: User[];
  invites: Invite[];
  subjects: ShareSubject[];
  shares: NamedShare[];
}) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [invites, setInvites] = useState(initialInvites);
  const [shares, setShares] = useState(initialShares);
  const [picked, setPicked] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = invites.filter((i) => !i.accepted_at && Date.parse(i.expires_at || '') > Date.now());

  const linkFor = (token: string) =>
    typeof window === 'undefined' ? `/join/${token}` : `${window.location.origin}/join/${token}`;

  const mint = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Could not make an invitation.');
        return;
      }
      setInvites((prev) => [body.invite, ...prev]);
      setLabel('');
      // Put the fresh link on the clipboard straight away — making it and
      // sending it are one action, and the copy button is a second trip.
      // Quietly, though: the link is printed in full right below, so a browser
      // that refuses the clipboard has cost nothing worth a warning.
      await copy(body.invite.token, { quiet: true });
    } finally {
      setBusy(false);
    }
  };

  const copy = async (token: string, { quiet = false } = {}) => {
    try {
      await navigator.clipboard.writeText(linkFor(token));
      setCopied(token);
      setTimeout(() => setCopied((c) => (c === token ? null : c)), 2000);
    } catch {
      if (!quiet) setError('Could not reach the clipboard — select the link and copy it by hand.');
    }
  };

  const revoke = async (token: string) => {
    const previous = invites;
    setInvites((prev) => prev.filter((i) => i.token !== token));
    const res = await fetch('/api/invites', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      setInvites(previous);
      setError('Could not withdraw that invitation.');
    }
  };

  const close = async (user: User) => {
    if (!confirm(`Close ${user.display_name || user.username}'s account? Their recipes stay in the database; they simply cannot sign in.`)) {
      return;
    }
    const previous = accounts;
    setAccounts((prev) => prev.filter((a) => a.id !== user.id));
    const res = await fetch(`/api/accounts/${user.id}`, { method: 'DELETE' });
    if (!res.ok) {
      setAccounts(previous);
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Could not close that account.');
    }
  };

  const shareLinkFor = (token: string) =>
    typeof window === 'undefined' ? `/s/${token}` : `${window.location.origin}/s/${token}`;

  const shareIt = async (e: React.FormEvent) => {
    e.preventDefault();
    const subject = subjects.find((x) => `${x.kind}:${x.id}` === picked);
    if (!subject) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/shares', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: subject.kind, subject_id: subject.id }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Could not make a share link.');
        return;
      }
      // Asking twice for the same cookbook hands back the link already sent,
      // so avoid listing it twice.
      setShares((prev) =>
        prev.some((x) => x.token === body.share.token) ? prev : [body.share, ...prev]
      );
      setPicked('');
      try {
        await navigator.clipboard.writeText(shareLinkFor(body.share.token));
        setCopied(body.share.token);
        setTimeout(() => setCopied((c) => (c === body.share.token ? null : c)), 2000);
      } catch {
        /* the link is printed below */
      }
    } finally {
      setBusy(false);
    }
  };

  const copyShare = async (token: string) => {
    try {
      await navigator.clipboard.writeText(shareLinkFor(token));
      setCopied(token);
      setTimeout(() => setCopied((c) => (c === token ? null : c)), 2000);
    } catch {
      setError('Could not reach the clipboard — select the link and copy it by hand.');
    }
  };

  const unshare = async (token: string) => {
    const previous = shares;
    setShares((prev) => prev.filter((x) => x.token !== token));
    const res = await fetch('/api/shares', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      setShares(previous);
      setError('Could not pull that link.');
    }
  };

  return (
    <div className="space-y-16">
      {error && <p className="text-sm text-text">{error}</p>}

      <section>
        <h2 className="text-xs uppercase tracking-wide text-text-secondary mb-4">
          Accounts · {accounts.length}
        </h2>
        <ul>
          {accounts.map((a) => (
            <li
              key={a.id}
              className="flex items-baseline justify-between gap-4 border-t border-border py-3"
            >
              <span className="text-text">
                {a.display_name || a.username}
                {a.role === 'owner' && (
                  <span className="text-text-secondary"> · keeper of the library</span>
                )}
              </span>
              <span className="flex items-baseline gap-4 shrink-0">
                <span className="text-xs text-text-secondary">since {when(a.created_at)}</span>
                {a.role !== 'owner' && (
                  <button
                    onClick={() => close(a)}
                    className="text-xs text-text-secondary underline underline-offset-4 hover:text-text hover:no-underline"
                  >
                    close
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-xs uppercase tracking-wide text-text-secondary mb-4">Share recipes</h2>
        <p className="text-sm text-text-secondary leading-relaxed mb-6 max-w-prose">
          Pick a cookbook or a source and make a link. Whoever opens it gets their own copies —
          theirs to change, and nothing they do touches yours. The link stays open, so sending it
          again after you have added a few brings across only the new ones.
        </p>

        <form onSubmit={shareIt} className="flex items-end gap-4">
          <div className="flex-1 max-w-sm">
            <label htmlFor="subject" className="block text-xs uppercase tracking-wide text-text-secondary mb-2">
              What to share
            </label>
            <select
              id="subject"
              value={picked}
              onChange={(e) => setPicked(e.target.value)}
              disabled={busy}
              className="w-full border-b border-border bg-transparent py-2 text-text focus:outline-none focus:border-text disabled:opacity-50"
            >
              <option value="">Choose…</option>
              <optgroup label="Cookbooks">
                {subjects
                  .filter((x) => x.kind === 'collection')
                  .map((x) => (
                    <option key={`collection:${x.id}`} value={`collection:${x.id}`}>
                      {x.name} · {x.recipeCount}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Sources">
                {subjects
                  .filter((x) => x.kind === 'source')
                  .map((x) => (
                    <option key={`source:${x.id}`} value={`source:${x.id}`}>
                      {x.name} · {x.recipeCount}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>
          <button
            type="submit"
            disabled={busy || !picked}
            className="text-sm text-text underline underline-offset-4 hover:no-underline disabled:opacity-40 disabled:no-underline pb-2"
          >
            {busy ? 'Making a link…' : 'Make a link'}
          </button>
        </form>

        {shares.length > 0 && (
          <ul className="mt-8">
            {shares.map((sh) => (
              <li key={sh.token} className="border-t border-border py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-text">
                    {sh.name}
                    <span className="text-text-secondary"> · {sh.kind === 'collection' ? 'cookbook' : 'source'}</span>
                  </span>
                  <span className="flex items-baseline gap-4 shrink-0">
                    <button
                      onClick={() => copyShare(sh.token)}
                      className="text-xs text-text-secondary hover:text-text inline-flex items-center gap-1"
                      aria-label="Copy the link"
                    >
                      {copied === sh.token ? <Check size={13} strokeWidth={1.8} /> : <Copy size={13} strokeWidth={1.8} />}
                      {copied === sh.token ? 'copied' : 'copy link'}
                    </button>
                    <button
                      onClick={() => unshare(sh.token)}
                      className="text-xs text-text-secondary underline underline-offset-4 hover:text-text hover:no-underline"
                    >
                      stop sharing
                    </button>
                  </span>
                </div>
                <p className="text-xs text-text-secondary mt-1 break-all font-mono">{shareLinkFor(sh.token)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-xs uppercase tracking-wide text-text-secondary mb-4">Invite someone</h2>
        <p className="text-sm text-text-secondary leading-relaxed mb-6 max-w-prose">
          There is no sign-up page — a link made here is the only way another account comes into
          being. Send it however you like; it works once, and stops working after two weeks.
        </p>
        <form onSubmit={mint} className="flex items-end gap-4">
          <div className="flex-1 max-w-xs">
            <label htmlFor="label" className="block text-xs uppercase tracking-wide text-text-secondary mb-2">
              Who it is for
            </label>
            <input
              id="label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Tori"
              disabled={busy}
              className="w-full border-b border-border bg-transparent py-2 text-text placeholder-text-secondary focus:outline-none focus:border-text disabled:opacity-50"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="text-sm text-text underline underline-offset-4 hover:no-underline disabled:opacity-40 pb-2"
          >
            {busy ? 'Making a link…' : 'Make a link'}
          </button>
        </form>
      </section>

      {open.length > 0 && (
        <section>
          <h2 className="text-xs uppercase tracking-wide text-text-secondary mb-4">
            Waiting to be opened · {open.length}
          </h2>
          <ul>
            {open.map((i) => (
              <li key={i.token} className="border-t border-border py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-text">{i.label || 'Unnamed'}</span>
                  <span className="flex items-baseline gap-4 shrink-0">
                    <span className="text-xs text-text-secondary">{daysLeft(i.expires_at)}</span>
                    <button
                      onClick={() => copy(i.token)}
                      className="text-xs text-text-secondary hover:text-text inline-flex items-center gap-1"
                      aria-label="Copy the link"
                    >
                      {copied === i.token ? <Check size={13} strokeWidth={1.8} /> : <Copy size={13} strokeWidth={1.8} />}
                      {copied === i.token ? 'copied' : 'copy link'}
                    </button>
                    <button
                      onClick={() => revoke(i.token)}
                      className="text-xs text-text-secondary underline underline-offset-4 hover:text-text hover:no-underline"
                    >
                      withdraw
                    </button>
                  </span>
                </div>
                <p className="text-xs text-text-secondary mt-1 break-all font-mono">{linkFor(i.token)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
