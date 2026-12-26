'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MONTHS } from '@/data/seasonal-regional';

export interface ProduceRow {
  slug: string;
  name: string;
  family: string;
  months: number[];
}

/** A compact "Jun–Sep" / "Mar, Jul, Nov" read of the months a crop is listed in,
 *  so a row says when the picture will actually be on screen. */
function season(months: number[]): string {
  if (months.length === 0) return 'never listed';
  if (months.length === 12) return 'all year';
  // Runs, wrapping December to January — asparagus in Feb-May is one run, and a
  // crop listed Nov-Feb should read that way rather than as "Jan, Feb, Nov, Dec".
  const set = new Set(months);
  const runs: number[][] = [];
  for (const m of months) {
    if (set.has((m + 11) % 12)) continue; // not the start of a run
    const run: number[] = [];
    for (let c = m; set.has(c); c = (c + 1) % 12) {
      run.push(c);
      if (run.length > 12) break;
    }
    runs.push(run);
  }
  if (runs.length === 0) return months.map((m) => MONTHS[m]).join(', ');
  return runs
    .map((r) => (r.length === 1 ? MONTHS[r[0]] : `${MONTHS[r[0]]}–${MONTHS[r[r.length - 1]]}`))
    .join(', ');
}

export default function ProducePhotoDesk({ rows }: { rows: ProduceRow[] }) {
  const [custom, setCustom] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'todo' | 'all'>('todo');
  const [q, setQ] = useState('');

  // One read of what's already on disk, then kept in step locally. Re-fetching
  // the list after every save would make each upload feel slower than it is.
  useEffect(() => {
    const ctl = new AbortController();
    fetch('/api/seasonal/photos', { signal: ctl.signal })
      .then((r) => r.json())
      .then((d) => setCustom(new Set<string>(d.custom ?? [])))
      .catch(() => {});
    return () => ctl.abort();
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'todo' && custom.has(r.slug)) return false;
      return !needle || r.name.toLowerCase().includes(needle) || r.family.toLowerCase().includes(needle);
    });
  }, [rows, filter, custom, q]);

  const done = rows.filter((r) => custom.has(r.slug)).length;

  return (
    <div>
      <div className="flex items-center gap-5 flex-wrap mb-5">
        {(['todo', 'all'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`text-[11px] uppercase tracking-[0.13em] pb-1 border-b transition-colors ${
              filter === f ? 'text-text border-text' : 'text-text-secondary border-transparent hover:text-text'
            }`}
          >
            {f === 'todo' ? `Needs a picture — ${rows.length - done}` : `All produce — ${rows.length}`}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a crop…"
          className="ml-auto border border-border px-2.5 py-1.5 text-[13px] w-[200px] bg-transparent focus:outline-none focus:border-text"
        />
      </div>

      {shown.length === 0 ? (
        <p className="text-text-secondary text-[13.5px] border border-dashed border-border p-10 text-center">
          {q ? `Nothing matching “${q}”.` : 'Every crop has a picture.'}
        </p>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-10 gap-y-7">
          {shown.map((r) => (
            <Row
              key={r.slug}
              r={r}
              has={custom.has(r.slug)}
              onSaved={() => setCustom((s) => new Set(s).add(r.slug))}
              onRemoved={() =>
                setCustom((s) => {
                  const n = new Set(s);
                  n.delete(r.slug);
                  return n;
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Row({
  r,
  has,
  onSaved,
  onRemoved,
}: {
  r: ProduceRow;
  has: boolean;
  onSaved: () => void;
  onRemoved: () => void;
}) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Bumped after every save so the <img> refetches — the URL is unchanged, and
  // without this the browser would keep showing the picture you just replaced.
  const [v, setV] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  async function send(body: FormData) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch('/api/seasonal/photos', { method: 'POST', body });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'could not save');
      setUrl('');
      setV((n) => n + 1);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await fetch(`/api/seasonal/photos?id=${encodeURIComponent(r.slug)}`, { method: 'DELETE' });
      setV((n) => n + 1);
      onRemoved();
    } finally {
      setBusy(false);
    }
  }

  function body(): FormData {
    const fd = new FormData();
    fd.set('produce', r.slug);
    return fd;
  }

  return (
    <div className="flex gap-4 border-b border-[#f0f0f0] pb-5">
      <div className="w-[110px] shrink-0">
        <div className="w-[110px] h-[110px] border border-border bg-[#fafafa] overflow-hidden flex items-center justify-center">
          {has ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/seasonal/photo/${r.slug}?v=${v}`}
              alt={r.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-[10.5px] uppercase tracking-[0.1em] text-text-secondary px-2 text-center">
              no picture
            </span>
          )}
        </div>
        <p className="text-[10px] uppercase tracking-[0.1em] text-text-secondary mt-1.5">
          {has ? 'yours · live' : '\u00a0'}
        </p>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2 flex-wrap">
          <h3 className="text-[15px] text-text">{r.name}</h3>
          <span className="text-[11.5px] text-text-secondary">{r.family}</span>
        </div>
        <p className="text-[12.5px] text-text-secondary mt-0.5 mb-2">{season(r.months)}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!url.trim()) return;
            const fd = body();
            fd.set('url', url.trim());
            send(fd);
          }}
          className="flex gap-2"
        >
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste an image URL and press Save…"
            className="flex-1 min-w-0 border border-border px-2.5 py-1.5 text-[13px] bg-transparent focus:outline-none focus:border-text"
          />
          <button
            type="submit"
            disabled={busy || !url.trim()}
            className="border border-border px-3 py-1.5 text-[13px] disabled:opacity-40 hover:border-text transition-colors"
          >
            {busy ? '…' : 'Save'}
          </button>
        </form>

        <div className="flex gap-4 mt-2 text-[12.5px]">
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="tlink disabled:opacity-40">
            upload a file
          </button>
          {has && (
            <button onClick={remove} disabled={busy} className="tlink disabled:opacity-40">
              remove
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const fd = body();
            fd.set('file', f);
            send(fd);
            e.target.value = '';
          }}
        />

        {err && <p className="text-[12.5px] text-[#a0522d] mt-1.5">{err}</p>}
      </div>
    </div>
  );
}
