'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DIET_CHIPS } from '@/lib/events/types';
import type { EventGuest } from '@/lib/events/types';
import { avoidLabels, nameKey } from '@/lib/events/people';
import type { Person } from '@/lib/events/people';

/**
 * The host's side of the table.
 *
 * The replies list used to be a read-out: whatever the guests had typed, in the
 * order they typed it, and nothing to be done about it. Which is fine until
 * somebody spells their own name wrong, two people share one phone, or a guest
 * tells you on Thursday rather than through the link. Then the one panel that
 * drives the whole dietary check is a panel you cannot correct.
 *
 * So each row opens. The host can change what a guest said, add somebody who
 * never used the link at all, and take a row off the table.
 */

type Draft = {
  name: string;
  rsvp: 'yes' | 'no' | null;
  plus_ones: number;
  avoids: string[];
  note: string;
};

const EMPTY: Draft = { name: '', rsvp: 'yes', plus_ones: 0, avoids: [], note: '' };

const toDraft = (g: EventGuest): Draft => ({
  name: g.name,
  rsvp: g.rsvp,
  plus_ones: g.plus_ones,
  avoids: g.avoids,
  note: g.note ?? '',
});

export default function GuestList({
  eventId,
  guests,
  known,
  allowPlusOnes,
}: {
  eventId: string;
  guests: EventGuest[];
  /** Guest-book rows for the people already at this table. */
  known: Person[];
  allowPlusOnes: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const knownBy = new Map(known.map((p) => [nameKey(p.name), p]));

  function open(g: EventGuest) {
    setEditing(g.id);
    setDraft(toDraft(g));
    setError(null);
  }

  function openNew() {
    setEditing('new');
    setDraft(EMPTY);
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
      const res = await fetch(`/api/events/${eventId}/guests`, {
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

  async function remove(g: EventGuest) {
    if (
      !confirm(
        `Take ${g.name} off this dinner? What the guest book knows about them stays where it is.`,
      )
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(`/api/events/${eventId}/guests?guest=${encodeURIComponent(g.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setError('That did not delete.');
        return;
      }
      close();
      router.refresh();
    } catch {
      setError('That did not delete.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col">
      {guests.map((g) =>
        editing === g.id ? (
          <Editor
            key={g.id}
            draft={draft}
            setDraft={setDraft}
            onSave={save}
            onCancel={close}
            onDelete={() => remove(g)}
            busy={busy}
            error={error}
            allowPlusOnes={allowPlusOnes}
            known={knownBy.get(nameKey(draft.name))}
          />
        ) : (
          <Row key={g.id} guest={g} person={knownBy.get(nameKey(g.name))} onOpen={() => open(g)} />
        ),
      )}

      {editing === 'new' && (
        <Editor
          draft={draft}
          setDraft={setDraft}
          onSave={save}
          onCancel={close}
          busy={busy}
          error={error}
          allowPlusOnes={allowPlusOnes}
          known={knownBy.get(nameKey(draft.name))}
          isNew
        />
      )}

      {/* Hidden while anything is open, so clicking it can't throw away edits
          that are halfway typed. */}
      {editing === null && (
        <button
          onClick={openNew}
          className="self-start text-[12.5px] text-text-secondary hover:text-text transition-colors mt-3"
        >
          + Add someone yourself
        </button>
      )}
    </div>
  );
}

/* ── one line at the table ──────────────────────────────────── */

function Row({
  guest,
  person,
  onOpen,
}: {
  guest: EventGuest;
  person?: Person;
  onOpen: () => void;
}) {
  return (
    <button
      onClick={onOpen}
      className="flex items-baseline gap-3 py-2 border-b border-border text-[12.5px] text-left group w-full"
    >
      <span className="flex-1 min-w-0 truncate">
        <span className="group-hover:underline underline-offset-4">{guest.name}</span>
        {guest.plus_ones ? ` +${guest.plus_ones}` : ''}
        {/* A quiet mark that this one is in the book, so the host can see at a
            glance whose restrictions are already being counted for them. */}
        {person && <span className="text-text-secondary"> · in the book</span>}
      </span>
      <span className={guest.rsvp === 'yes' ? 'text-[#4a6b52]' : 'text-text-secondary'}>
        {guest.rsvp === 'yes' ? 'coming' : guest.rsvp === 'no' ? "can't" : 'started'}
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
  allowPlusOnes,
  known,
  isNew,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
  busy: boolean;
  error: string | null;
  allowPlusOnes: boolean;
  /** The guest book row this name matches, if any. */
  known?: Person;
  isNew?: boolean;
}) {
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });

  function toggleChip(id: string) {
    set('avoids', draft.avoids.includes(id) ? draft.avoids.filter((a) => a !== id) : [...draft.avoids, id]);
  }

  const RSVPS: { value: 'yes' | 'no' | null; label: string }[] = [
    { value: 'yes', label: 'Coming' },
    { value: 'no', label: "Can't" },
    { value: null, label: 'No answer' },
  ];

  return (
    <div className="border border-text p-4 my-3 flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">Name</span>
        <input
          autoFocus
          value={draft.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="Who is coming"
          className="text-[15px] bg-transparent border-b border-border focus:border-text outline-none py-1.5"
        />
      </label>

      {/* Reached by name as you type it, so a typo shows as the book going
          quiet rather than as a wrong match. */}
      {known && (
        <p className="text-[12px] text-text-secondary m-0 leading-[1.5] pl-3 border-l border-border">
          <span className="uppercase tracking-[0.1em] text-[9.5px]">In the guest book</span>{' '}
          {[
            known.allergies.length ? `can't have ${known.allergies.join(', ')}` : '',
            known.avoids.length ? avoidLabels(known.avoids).join(', ').toLowerCase() : '',
            known.dislikes.length ? `rather not ${known.dislikes.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'nothing noted yet'}
          . Counted already — no need to tick it again below.
        </p>
      )}

      <div className="flex flex-wrap items-end gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">Reply</span>
          <div className="flex gap-2">
            {RSVPS.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => set('rsvp', r.value)}
                className={`text-[12px] px-3 py-1.5 border transition-colors ${
                  draft.rsvp === r.value
                    ? 'border-text text-text'
                    : 'border-border text-text-secondary hover:border-text'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {allowPlusOnes && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">
              Bringing
            </span>
            <input
              type="number"
              min={0}
              max={10}
              value={draft.plus_ones}
              onChange={(e) => set('plus_ones', Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
              className="w-20 text-[13px] bg-transparent border-b border-border focus:border-text outline-none py-1.5"
            />
          </label>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">
          What they don&rsquo;t eat
        </span>
        <div className="flex flex-wrap gap-2">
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

      <label className="flex flex-col gap-1.5">
        <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary">
          What they said
        </span>
        <textarea
          value={draft.note}
          onChange={(e) => set('note', e.target.value)}
          rows={2}
          placeholder="Running late, will eat before."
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
          {busy ? 'Saving…' : isNew ? 'Add them' : 'Save'}
        </button>
        <button
          onClick={onCancel}
          className="text-[12.5px] text-text-secondary hover:text-text transition-colors"
        >
          Cancel
        </button>
        {onDelete && (
          <button
            onClick={onDelete}
            disabled={busy}
            className="text-[12.5px] text-text-secondary hover:text-[#a0522d] transition-colors ml-auto"
          >
            Take off the list
          </button>
        )}
      </div>
    </div>
  );
}
