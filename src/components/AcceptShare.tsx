'use client';

import { useState } from 'react';

export default function AcceptShare({
  token,
  subject,
  count,
  alreadyHave,
  from,
}: {
  token: string;
  subject: string;
  count: number;
  alreadyHave: number;
  from: string;
}) {
  const [state, setState] = useState<'idle' | 'working' | 'done'>('idle');
  const [result, setResult] = useState<{ copied: number; alreadyHad: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fresh = count - alreadyHave;

  const accept = async () => {
    setState('working');
    setError(null);
    try {
      const res = await fetch(`/api/accept-share/${token}`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Could not copy those recipes.');
        setState('idle');
        return;
      }
      setResult(body);
      setState('done');
    } catch {
      setError('Could not reach the server. Try again.');
      setState('idle');
    }
  };

  if (state === 'done' && result) {
    return (
      <div>
        <h1 className="text-2xl text-text mb-3">
          {result.copied === 0
            ? 'Nothing new to add'
            : `${result.copied} recipe${result.copied === 1 ? '' : 's'} added`}
        </h1>
        <p className="text-sm text-text-secondary leading-relaxed mb-8">
          {result.copied === 0
            ? 'You already have everything in this one. Nothing was changed, and anything added later will still reach you.'
            : `They are yours now — in your recipes, under your name. Change them however you cook them; ${from} will not see the difference unless you send a version back. Anything ${from} adds to this one later will turn up here on its own.`}
          {result.alreadyHad > 0 && result.copied > 0 && (
            <> {result.alreadyHad} you already had {result.alreadyHad === 1 ? 'was' : 'were'} left alone.</>
          )}
        </p>
        <a href="/" className="text-sm text-text underline underline-offset-4 hover:no-underline">
          Open my recipes
        </a>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl text-text mb-3">
        {from} shared {subject}
      </h1>
      <p className="text-sm text-text-secondary leading-relaxed mb-8">
        {count} recipe{count === 1 ? '' : 's'}. Taking them makes your own copies — yours to
        change, and nothing you do to them touches {from}&rsquo;s. Anything {from} adds to it
        later will turn up in your recipes too.
        {alreadyHave > 0 && (
          <>
            {' '}
            You already have {alreadyHave} of {count === alreadyHave ? 'them' : 'these'}
            {fresh > 0 ? `, so ${fresh} would be new` : ''}. Anything you already took is left
            exactly as you have it.
          </>
        )}
      </p>

      {error && <p className="text-sm text-text mb-6">{error}</p>}

      <button
        onClick={accept}
        disabled={state === 'working' || count === 0}
        className="text-sm text-text underline underline-offset-4 hover:no-underline disabled:opacity-40 disabled:no-underline"
      >
        {state === 'working'
          ? 'Copying…'
          : count === 0
            ? 'Nothing here yet'
            : fresh === 0
              ? 'Check for new ones'
              : `Add ${fresh} to my recipes`}
      </button>
    </div>
  );
}
