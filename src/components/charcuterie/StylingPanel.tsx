"use client";

import { useState } from "react";
import { stylingFor } from "@/lib/charcuterie/styling";
import type { Cat } from "@/lib/charcuterie/types";

/**
 * How to handle what is on the board, by category.
 *
 * This replaced a per-ingredient arrangement picker. The technique is nearly
 * always a property of the category rather than the particular cheese — you
 * ruffle any thin cured meat, you lever shards off any aged hard cheese — so
 * saying it once while you build beats asking it once per ingredient.
 *
 * It follows the board: only categories you have actually placed show up, so
 * this stays a reading of your board rather than a manual.
 */
export function StylingPanel({ cats }: { cats: Cat[] }) {
  const notes = stylingFor(cats);
  // `undefined` means nobody has touched it yet, so the first note opens itself.
  // `null` means it was deliberately closed, which must stick. A plain
  // useState(notes[0]) would not work: the initialiser runs once, on an empty
  // board, and the panel would then stay shut once food arrived.
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  const shown = open === undefined ? notes[0]?.label ?? null : open;

  if (notes.length === 0) {
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9a9a9a]">
          Styling
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-text-secondary">
          Fill a few sections and this will say how to handle what you picked.
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9a9a9a]">
        Styling · how to handle what you picked
      </p>
      <div className="mt-2.5">
        {notes.map((n) => {
          const isOpen = shown === n.label;
          return (
            <div key={n.label} className="border-b border-[#f0f0f0] last:border-b-0">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : n.label)}
                className="flex w-full items-baseline justify-between gap-3 py-2 text-left"
              >
                <span className="text-[13px] text-text">{n.label}</span>
                <span className="shrink-0 text-[11px] text-text-secondary">
                  {isOpen ? "−" : "+"}
                </span>
              </button>
              {isOpen && (
                <div className="pb-3">
                  <p className="text-[11.5px] leading-relaxed text-text-secondary">{n.lead}</p>
                  <ul className="mt-2 space-y-1.5">
                    {n.moves.map((m) => (
                      <li
                        key={m}
                        className="pl-3 text-[11.5px] leading-relaxed text-text-secondary before:ml-[-0.75rem] before:mr-[0.35rem] before:content-['·']"
                      >
                        {m}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
