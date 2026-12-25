'use client';

import { useMemo, useRef, useState } from 'react';
import { CUISINE_SUGGESTIONS, joinCuisines, splitCuisines } from '@/lib/cuisine';

/**
 * Where a recipe comes from — one tradition or several.
 *
 * Reads like a sentence being built: pick Italian, then add Chinese, and the
 * field shows "Italian + Chinese" and calls it fusion. No checkboxes and no
 * separate "fusion" choice: naming a second cuisine is what makes it one.
 *
 * Type to search (yours first, then common traditions), Enter or a comma to
 * add, Backspace on an empty box to take the last one back off. Anything
 * typed that is not in a list is added as written.
 */
export default function CuisinePicker({
  value,
  onChange,
  yours,
}: {
  /** Stored form, ", "-joined. */
  value: string;
  onChange: (next: string) => void;
  /** The cuisines this cookbook already uses — offered first. */
  yours: string[];
}) {
  const picked = splitCuisines(value);
  const pickedKeys = new Set(picked.map((c) => c.toLowerCase()));
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const options = useMemo(() => {
    const q = text.trim().toLowerCase();
    const seen = new Set<string>();
    const mine: string[] = [];
    const rest: string[] = [];
    for (const c of yours) {
      const k = c.toLowerCase();
      if (seen.has(k) || pickedKeys.has(k)) continue;
      seen.add(k);
      if (!q || k.includes(q)) mine.push(c);
    }
    for (const c of CUISINE_SUGGESTIONS) {
      const k = c.toLowerCase();
      if (seen.has(k) || pickedKeys.has(k)) continue;
      seen.add(k);
      if (q && k.includes(q)) rest.push(c);
    }
    // Prefix matches before mid-word ones: "it" → Italian before British.
    const rank = (a: string, b: string) =>
      Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q));
    if (q) {
      mine.sort(rank);
      rest.sort(rank);
    }
    // With nothing typed, show only yours (and a few common ones if you have
    // none yet) — a wall of fifty countries is not a suggestion.
    if (!q && mine.length === 0) {
      return CUISINE_SUGGESTIONS.filter((c) => !pickedKeys.has(c.toLowerCase())).slice(0, 10);
    }
    return [...mine, ...rest].slice(0, q ? 8 : 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, yours, value]);

  const typed = text.trim();
  const exact = options.some((o) => o.toLowerCase() === typed.toLowerCase());
  const canCreate = Boolean(typed) && !exact && !pickedKeys.has(typed.toLowerCase());
  // The rows the keyboard walks: suggestions, then "Add 'x'".
  const rows = canCreate ? [...options, `__new__`] : options;

  const add = (c: string) => {
    const v = c.replace(/\s+/g, ' ').trim();
    if (!v) return;
    onChange(joinCuisines([...picked, v]));
    setText('');
    setHi(0);
    inputRef.current?.focus();
  };
  const remove = (c: string) => {
    onChange(joinCuisines(picked.filter((p) => p !== c)));
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || (e.key === 'Tab' && typed)) {
      // Enter never submits the surrounding form from here.
      e.preventDefault();
      if (!typed) return;
      const row = open ? rows[hi] : undefined;
      add(row && row !== '__new__' ? row : typed);
    } else if (e.key === 'Backspace' && !text && picked.length) {
      e.preventDefault();
      remove(picked[picked.length - 1]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHi((h) => Math.min(h + 1, Math.max(rows.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const fusion = picked.length > 1;

  return (
    <div className="relative">
      <div
        onClick={() => inputRef.current?.focus()}
        className="flex flex-wrap items-center gap-1.5 min-h-[42px] px-2.5 py-1.5 border border-border rounded-lg bg-white cursor-text focus-within:ring-2 focus-within:ring-primary"
      >
        {picked.map((c, i) => (
          <span key={c} className="flex items-center gap-1.5">
            {i > 0 && (
              <span aria-hidden className="text-text-secondary text-sm select-none">+</span>
            )}
            <span className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full border border-text/80 text-[13px] text-text bg-white">
              {c}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); remove(c); }}
                aria-label={`Remove ${c}`}
                className="w-4 h-4 inline-flex items-center justify-center rounded-full text-text-secondary hover:bg-text hover:text-white leading-none text-[11px]"
              >
                ×
              </button>
            </span>
          </span>
        ))}
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => {
            // A comma typed mid-word (or pasted "Italian, Thai") adds what came before it.
            const v = e.target.value;
            if (v.includes(',')) {
              const parts = v.split(',');
              const last = parts.pop() || '';
              const toAdd = parts.map((p) => p.trim()).filter(Boolean);
              if (toAdd.length) onChange(joinCuisines([...picked, ...toAdd]));
              setText(last.trimStart());
            } else {
              setText(v);
            }
            setOpen(true);
            setHi(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder={picked.length === 0 ? 'Cuisine — e.g. Italian' : 'blend in another…'}
          aria-label="Cuisine"
          // The outer box carries the focus ring; the global one would double it.
          style={{ boxShadow: 'none' }}
          className="flex-1 min-w-[8rem] py-1 px-1 text-sm bg-transparent border-0 outline-none focus-visible:outline-none placeholder:text-text-secondary"
        />
        {fusion && (
          <span className="ml-auto text-[11px] uppercase tracking-[0.12em] text-text-secondary select-none pr-1">
            fusion
          </span>
        )}
      </div>

      {open && rows.length > 0 && (
        <div
          // Keep focus in the box while choosing, so the list doesn't close
          // under the click.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-30 left-0 right-0 mt-1 p-2 bg-white border border-border rounded-lg shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
        >
          {!typed && (
            <p className="px-1 pb-1.5 text-[11px] text-text-secondary">
              {picked.length === 0
                ? (yours.length ? 'In your cookbook' : 'Pick one, or type your own')
                : 'Add another to make it a fusion'}
            </p>
          )}
          <div className={typed ? 'flex flex-col' : 'flex flex-wrap gap-1.5'}>
            {rows.map((row, i) =>
              row === '__new__' ? (
                <button
                  key="__new__"
                  type="button"
                  onMouseEnter={() => setHi(i)}
                  onClick={() => add(typed)}
                  className={`text-left px-2 py-1.5 rounded text-sm ${hi === i ? 'bg-[#f4f4f4]' : ''}`}
                >
                  Add “{typed}”
                </button>
              ) : typed ? (
                <button
                  key={row}
                  type="button"
                  onMouseEnter={() => setHi(i)}
                  onClick={() => add(row)}
                  className={`text-left px-2 py-1.5 rounded text-sm ${hi === i ? 'bg-[#f4f4f4]' : ''}`}
                >
                  {row}
                </button>
              ) : (
                <button
                  key={row}
                  type="button"
                  onClick={() => add(row)}
                  className="px-2.5 py-1 rounded-full border border-border text-[13px] text-text hover:border-text"
                >
                  {row}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
