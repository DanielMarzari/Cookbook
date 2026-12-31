'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DIET_CHIPS } from '@/lib/events/types';
import type { Person, PersonSuggestion } from '@/lib/events/people';

/**
 * The guest book.
 *
 * One row per person, opened in place. The two free-text lists are kept apart
 * on purpose: serving somebody a thing they dislike is a shame, and serving
 * them a thing they are allergic to is an ambulance, so they are never one
 * field with a severity dropdown.
 */

type Draft = {
  name: string;
  avoids: string[];
  allergies: string[];
  dislikes: string[];
  likes: string[];
  note: string;
};

const EMPTY: Draft = { name: '', avoids: [], allergies: [], dislikes: [], likes: [], note: '' };

const toDraft = (p: Person): Draft => ({
  name: p.name,
  avoids: p.avoids,
  allergies: p.allergies,
  dislikes: p.dislikes,
  likes: p.likes,
  note: p.note ?? '',
});

export default function PeopleRoster({
  people,
  counts,
  suggestions,
}: {
  people: Person[];
  /** Dinners attended, keyed by lowercased name. */
  counts: Record<string, number>;
  suggestions: PersonSuggestion[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        [...p.allergies, ...p.dislikes, ...p.likes].some((w) => w.toLowerCase().includes(q)) ||
        p.avoids.some((a) => (DIET_CHIPS.find((c) => c.id === a)?.label ?? a).toLowerCase().includes(q)),
    );
  }, [people, query]);

  function open(p: Person) {
    setEditing(p.id);
    setDraft(toDraft(p));
    setError(null);
  }

  function openNew(seed?: Partial<Draft>) {
    setEditing('new');
    setDraft({ ...EMPTY, ...seed });
    setError(null);
  }

  function close() {
    setEditing(null);
    setDraft(EMPTY);
    setError(null);
  }

  async function save() {
    if (!draft.name.trim()) {
      setError('A name is required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/people', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, id: editing === 'new' ? undefined : editing }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error ?? 'That did not save.');
        return;
      }
      close();
      router.refresh();
    } catch {
      setError('That did not save.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: Person) {
    if (!confirm(`Take ${p.name} out of the book? Their dinner replies stay where they are.`)) return;
    setBusy(true);
    try {
      await fetch(`/api/people?person=${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      close();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8">
      <div className="flex items-center gap-4 flex-wrap">
        <button
          onClick={() => openNew()}
          className="text-[12.5px] border border-border px-4 py-2 hover:border-text transition-colors"
        >
          Add someone
        </button>
        {people.length > 4 && (
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search names, or what they avoid"
            className="flex-1 min-w-[200px] text-[12.5px] bg-transparent border-b border-border focus:border-text outline-none py-2"
          />
        )}
      </div>

      {editing === 'new' && (
        <Editor
          draft={draft}
          setDraft={setDraft}
          onSave={save}
          onCancel={close}
          busy={busy}
          error={error}
          isNew
        />
      )}

      {people.length === 0 && editing !== 'new' ? (
        <p className="text-[14px] text-text-secondary mt-10 max-w-[56ch] leading-relaxed">
          Nobody in the book yet. Put someone in and what they can&rsquo;t have gets checked against
          every menu you write, whether or not they remember to say so on the invitation.
        </p>
      ) : (
        <div className="mt-8 flex flex-col">
          {shown.map((p) =>
            editing === p.id ? (
              <Editor
                key={p.id}
                draft={draft}
                setDraft={setDraft}
                onSave={save}
                onCancel={close}
                onDelete={() => remove(p)}
                busy={busy}
                error={error}
              />
            ) : (
              <Row
                key={p.id}
                person={p}
                dinners={counts[p.name.toLowerCase()] ?? 0}
                onOpen={() => open(p)}
              />
            ),
          )}
          {shown.length === 0 && people.length > 0 && (
            <p className="text-[13px] text-text-secondary py-6 m-0">Nobody matches that.</p>
          )}
        </div>
      )}

      {suggestions.length > 0 && (
        <section className="mt-16">
          <h2 className="text-[11px] uppercase tracking-[0.13em] text-text-secondary border-b border-text pb-2 m-0">
            Already answered an invitation
          </h2>
          <p className="text-[12.5px] text-text-secondary mt-3 mb-4 max-w-[62ch] leading-relaxed">
            These names came back on a reply and aren&rsquo;t in the book. Adding one keeps what they
            told you — so the next menu is checked against it without them having to say it again.
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s.name}
                onClick={() =>
                  openNew({ name: s.name, avoids: s.avoids, note: s.note ?? '' })
                }
                className="text-[12.5px] border border-border px-3 py-1.5 hover:border-text transition-colors text-left"
              >
                {s.name}
                <span className="text-text-secondary">
                  {s.dinners > 1 ? ` · ${s.dinners} dinners` : ''}
                  {s.avoids.length ? ` · ${s.avoids.length} noted` : ''}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ── one line in the book ───────────────────────────────────── */

function Row({ person, dinners, onOpen }: { person: Person; dinners: number; onOpen: () => void }) {
  const chips = person.avoids.map((a) => DIET_CHIPS.find((c) => c.id === a)?.label ?? a);

  return (
    <button
      onClick={onOpen}
      className="grid grid-cols-[1fr_auto] gap-4 items-baseline py-4 border-b border-border text-left group"
    >
      <div className="min-w-0">
        <span className="text-[17px] group-hover:underline underline-offset-4">{person.name}</span>

        {person.allergies.length > 0 && (
          <span className="block text-[12.5px] text-[#a0522d] mt-1.5">
            Can&rsquo;t have {person.allergies.join(', ')}
          </span>
        )}

        {(chips.length > 0 || person.dislikes.length > 0) && (
          <span className="block text-[12.5px] text-text-secondary mt-1">
            {[chips.join(', '), person.dislikes.length ? `rather not: ${person.dislikes.join(', ')}` : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}

        {person.likes.length > 0 && (
          <span className="block text-[12.5px] text-[#4a6b52] mt-1">Loves {person.likes.join(', ')}</span>
        )}

        {person.note && (
          <span className="block text-[12px] text-text-secondary mt-1.5 leading-[1.5]">{person.note}</span>
        )}
      </div>

      <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary whitespace-nowrap">
        {dinners > 0 ? `${dinners} dinner${dinners === 1 ? '' : 's'}` : ''}
      </span>
    </button>
  );
}

/* ── the editor ─────────────────────────────────────────────── */

function Editor({
  draft,
  setDraft,
  onSave,
  onCancel,
  onDelete,
  busy,
  error,
  isNew,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
  busy: boolean;
  error: string | null;
  isNew?: boolean;
}) {
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });

  function toggleChip(id: string) {
    set('avoids', draft.avoids.includes(id) ? draft.avoids.filter((a) => a !== id) : [...draft.avoids, id]);
  }

  return (
    <div className="border border-text p-5 my-6 flex flex-col gap-6">
      <label className="flex flex-col gap-1.5">
        <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">Name</span>
        <input
          autoFocus={isNew}
          value={draft.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="Who is it"
          className="text-[17px] bg-transparent border-b border-border focus:border-text outline-none py-1.5"
        />
      </label>

      <div className="flex flex-col gap-2">
        <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">
          Dietary
        </span>
        <p className="text-[12px] text-text-secondary m-0 max-w-[62ch] leading-[1.5]">
          The same list the invitation offers, and the one the menu check reads: a dish made with
          butter knows it fails &ldquo;no dairy&rdquo; without anyone writing &ldquo;butter&rdquo;
          down.
        </p>
        <div className="flex flex-wrap gap-2 mt-1">
          {DIET_CHIPS.map((c) => {
            const on = draft.avoids.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleChip(c.id)}
                className={`text-[12px] px-3 py-1.5 border transition-colors ${
                  on ? 'border-text text-text' : 'border-border text-text-secondary hover:border-text'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      <WordList
        label="Can't have"
        hint="Allergies and hard noes — mushrooms, cilantro, anything the list above has no word for. Checked against every dish's ingredients, and flagged loudly."
        words={draft.allergies}
        onChange={(w) => set('allergies', w)}
        tone="warn"
      />

      <WordList
        label="Rather not"
        hint="They'll eat it, they'd just rather you didn't. Flagged quietly."
        words={draft.dislikes}
        onChange={(w) => set('dislikes', w)}
      />

      <WordList
        label="Loves"
        hint="What worked. A dish, or the combination — &ldquo;lamb with pomegranate&rdquo;."
        words={draft.likes}
        onChange={(w) => set('likes', w)}
        tone="good"
      />

      <label className="flex flex-col gap-1.5">
        <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">Anything else</span>
        <textarea
          value={draft.note}
          onChange={(e) => set('note', e.target.value)}
          rows={3}
          placeholder="Not drinking at the moment. Brings her own bread."
          className="text-[13px] bg-transparent border border-border focus:border-text outline-none p-2.5 leading-[1.6] resize-y"
        />
      </label>

      {error && <p className="text-[12.5px] text-[#a0522d] m-0">{error}</p>}

      <div className="flex items-center gap-4 flex-wrap">
        <button
          onClick={onSave}
          disabled={busy}
          className="text-[12.5px] border border-text px-5 py-2 hover:bg-text hover:text-bg transition-colors disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button onClick={onCancel} className="text-[12.5px] text-text-secondary hover:text-text transition-colors">
          Cancel
        </button>
        {onDelete && (
          <button
            onClick={onDelete}
            disabled={busy}
            className="text-[12.5px] text-text-secondary hover:text-[#a0522d] transition-colors ml-auto"
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * A list of typed words.
 *
 * Entries are separate rather than one comma-separated line because each one is
 * matched against the menu on its own — "mushrooms, no raw fish" as a single
 * string matches nothing at all.
 */
function WordList({
  label,
  hint,
  words,
  onChange,
  tone,
}: {
  label: string;
  hint: string;
  words: string[];
  onChange: (w: string[]) => void;
  tone?: 'warn' | 'good';
}) {
  const [entry, setEntry] = useState('');

  const colour = tone === 'warn' ? 'text-[#a0522d]' : tone === 'good' ? 'text-[#4a6b52]' : 'text-text';

  function add() {
    // Commas are how people type lists even when the box takes one at a time.
    const parts = entry
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = [...words];
    for (const p of parts) if (!next.some((w) => w.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setEntry('');
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">{label}</span>
      <p className="text-[12px] text-text-secondary m-0 max-w-[62ch] leading-[1.5]">{hint}</p>

      {words.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-1">
          {words.map((w) => (
            <span
              key={w}
              className={`inline-flex items-center gap-2 text-[12px] border border-border px-2.5 py-1 ${colour}`}
            >
              {w}
              <button
                type="button"
                onClick={() => onChange(words.filter((x) => x !== w))}
                aria-label={`Remove ${w}`}
                className="text-text-secondary hover:text-text leading-none"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3 mt-1">
        <input
          value={entry}
          // Three of these boxes sit on the page with the same placeholder, so
          // without this a screen reader reads "one thing, then Enter" three
          // times and never says which list it is adding to.
          aria-label={label}
          onChange={(e) => setEntry(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
          placeholder="One thing, then Enter"
          className="flex-1 text-[12.5px] bg-transparent border-b border-border focus:border-text outline-none py-1.5"
        />
      </div>
    </div>
  );
}
