'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GripVertical, Plus, X } from 'lucide-react';

export interface StepDraft {
  text: string;
  timer_minutes?: number;
  timer_label?: string;
  section?: string;
}

interface StepListProps {
  steps: StepDraft[];
  onChange: (next: StepDraft[]) => void;
  /** Sections the recipe's ingredient list defines, if steps can be filed under one. */
  sectionNames?: string[];
  /** Some editors refuse to let the last step go. */
  keepAtLeastOne?: boolean;
}

const BLANK: StepDraft = { text: '', timer_minutes: undefined, timer_label: '' };

function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  return next;
}

/** The hairline between two steps, with the plus that opens a step there. */
function Seam({ onAdd, label }: { onAdd: () => void; label: string }) {
  return (
    <div className="group/seam relative flex items-center py-1">
      <div className="h-px flex-1 bg-border opacity-0 group-hover/seam:opacity-100 transition-opacity" />
      <button
        type="button"
        onClick={onAdd}
        title={label}
        aria-label={label}
        className="mx-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-text-secondary opacity-50 hover:opacity-100 hover:border-primary hover:text-primary hover:bg-primary/10 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-primary transition-all"
      >
        <Plus size={14} />
      </button>
      <div className="h-px flex-1 bg-border opacity-0 group-hover/seam:opacity-100 transition-opacity" />
    </div>
  );
}

/**
 * The instruction editor, shared by writing a recipe and editing one.
 *
 * Two things a cook needs that a plain list doesn't give: a step can be
 * remembered late and belongs in the middle, and the order you first wrote
 * them in is rarely the order you cook them in. So every seam between steps
 * carries a plus, and every step carries a handle.
 */
export default function StepList({ steps, onChange, sectionNames = [], keepAtLeastOne = false }: StepListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  // The step to put the cursor in once it has rendered — so a step added in
  // the middle is ready to type into, not just sitting there.
  const focusOn = useRef<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const dragFrom = useRef<number | null>(null);
  // A drag reads the list it is moving through, so the handlers need whatever
  // the latest render passed, not what the closure caught.
  const stepsRef = useRef(steps);
  useEffect(() => {
    stepsRef.current = steps;
  });
  const pointerY = useRef(0);
  const wantHandle = useRef<number | null>(null);
  const scrolling = useRef<number | null>(null);

  const set = (next: StepDraft[]) => onChange(next);

  const insertAt = (idx: number) => {
    focusOn.current = idx;
    const next = steps.slice();
    // A step dropped between two others inherits the section it lands in, which
    // is nearly always the one meant.
    const neighbour = steps[idx - 1] ?? steps[idx];
    next.splice(idx, 0, { ...BLANK, section: neighbour?.section });
    set(next);
  };

  const update = (idx: number, field: keyof StepDraft, value: string | number | undefined) => {
    set(steps.map((s, i) => (i === idx ? { ...s, [field]: value } : s)));
  };

  const remove = (idx: number) => set(steps.filter((_, i) => i !== idx));

  /** Which step the pointer is currently over, by row midpoints. */
  const indexAt = (y: number): number | null => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[data-step]');
    if (!rows) return null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return rows.length - 1;
  };

  /** Put the step being dragged wherever the pointer now is. */
  const considerMove = () => {
    const from = dragFrom.current;
    if (from === null) return;
    const to = indexAt(pointerY.current);
    if (to === null || to === from) return;
    dragFrom.current = to;
    setDragging(to);
    const next = move(stepsRef.current, from, to);
    // Two moves can land in one frame, before the effect below catches up.
    stepsRef.current = next;
    onChange(next);
  };

  // Near the top or bottom of the window the page creeps along with the drag,
  // so a step can reach the other end of a long recipe without letting go —
  // on a phone there is no second hand to scroll with.
  const edgeScroll = () => {
    if (dragFrom.current === null) return;
    const EDGE = 90;
    const y = pointerY.current;
    const dy = y < EDGE ? -12 : y > window.innerHeight - EDGE ? 12 : 0;
    if (dy) {
      window.scrollBy(0, dy);
      considerMove();
    }
    scrolling.current = requestAnimationFrame(edgeScroll);
  };

  const stopDrag = () => {
    dragFrom.current = null;
    setDragging(null);
    if (scrolling.current !== null) cancelAnimationFrame(scrolling.current);
    scrolling.current = null;
  };

  useEffect(() => () => {
    if (scrolling.current !== null) cancelAnimationFrame(scrolling.current);
  }, []);

  useLayoutEffect(() => {
    if (wantHandle.current === null) return;
    listRef.current?.querySelector<HTMLElement>(`[data-handle="${wantHandle.current}"]`)?.focus();
    wantHandle.current = null;
  });

  const onHandleDown = (idx: number) => (e: React.PointerEvent) => {
    if (steps.length < 2) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragFrom.current = idx;
    pointerY.current = e.clientY;
    setDragging(idx);
    scrolling.current = requestAnimationFrame(edgeScroll);
  };

  const onHandleMove = (e: React.PointerEvent) => {
    if (dragFrom.current === null) return;
    pointerY.current = e.clientY;
    considerMove();
  };

  const onHandleUp = (e: React.PointerEvent) => {
    if (dragFrom.current === null) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    stopDrag();
  };

  // Arrow keys do the same job from the keyboard, where a drag can't reach.
  const onHandleKey = (idx: number) => (e: React.KeyboardEvent) => {
    const to = e.key === 'ArrowUp' ? idx - 1 : e.key === 'ArrowDown' ? idx + 1 : null;
    if (to === null || to < 0 || to >= steps.length) return;
    e.preventDefault();
    set(move(steps, idx, to));
    // Keep the handle under the finger: hold the arrow and the step keeps going.
    // It has to wait for the commit, and holding the key outruns a timer.
    wantHandle.current = to;
  };

  if (steps.length === 0) {
    return (
      <button
        type="button"
        onClick={() => insertAt(0)}
        className="flex items-center gap-2 px-4 py-2 text-primary hover:bg-primary/10 rounded-lg transition-colors"
      >
        <Plus size={20} />
        Add the first step
      </button>
    );
  }

  return (
    <div ref={listRef}>
      {steps.map((inst, idx) => (
        <div key={idx}>
          {idx === 0 ? <Seam onAdd={() => insertAt(0)} label="Add a step above step 1" /> : null}
          <div
            data-step={idx}
            className={`flex gap-2 border border-border rounded-lg p-4 bg-surface transition-shadow ${
              dragging === idx ? 'shadow-lg ring-1 ring-primary' : ''
            }`}
          >
            {/* The handle: hold it and the step follows the pointer. */}
            <button
              type="button"
              data-handle={idx}
              onPointerDown={onHandleDown(idx)}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleUp}
              onKeyDown={onHandleKey(idx)}
              aria-label={`Reorder step ${idx + 1} — drag, or use the arrow keys`}
              className={`-ml-1 self-start mt-0.5 shrink-0 rounded p-1 text-text-secondary hover:text-text hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${
                steps.length > 1 ? 'cursor-grab active:cursor-grabbing' : 'opacity-30 cursor-default'
              }`}
              style={{ touchAction: 'none' }}
            >
              <GripVertical size={18} />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-2">
                <span className="font-semibold text-primary">Step {idx + 1}</span>
                {sectionNames.length > 0 && (
                  <select
                    value={inst.section || ''}
                    onChange={(e) => update(idx, 'section', e.target.value)}
                    className="text-sm px-2 py-1 border border-border rounded focus:outline-none focus:ring-2 focus:ring-primary text-text-secondary"
                    aria-label={`Section for step ${idx + 1}`}
                  >
                    <option value="">No section</option>
                    {sectionNames.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                )}
                {(!keepAtLeastOne || steps.length > 1) && (
                  <button
                    type="button"
                    onClick={() => remove(idx)}
                    aria-label={`Delete step ${idx + 1}`}
                    className="ml-auto p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>

              <textarea
                placeholder="Instruction text"
                value={inst.text}
                ref={(el) => {
                  if (el && focusOn.current === idx) {
                    focusOn.current = null;
                    el.focus();
                  }
                }}
                onChange={(e) => update(idx, 'text', e.target.value)}
                rows={2}
                className="w-full px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary mb-2"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Timer (minutes)"
                  value={inst.timer_minutes ?? ''}
                  onChange={(e) => update(idx, 'timer_minutes', e.target.value ? parseInt(e.target.value) : undefined)}
                  className="px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <input
                  type="text"
                  placeholder="Timer label"
                  value={inst.timer_label || ''}
                  onChange={(e) => update(idx, 'timer_label', e.target.value)}
                  className="px-4 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          </div>
          <Seam
            onAdd={() => insertAt(idx + 1)}
            label={idx === steps.length - 1 ? 'Add a step at the end' : `Add a step between ${idx + 1} and ${idx + 2}`}
          />
        </div>
      ))}
    </div>
  );
}
