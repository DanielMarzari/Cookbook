'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from '@/lib/toast';
import type { TodoGroup, TodoItem } from '@/lib/todos';

/**
 * The to-do list, rendered from what the library is missing.
 *
 * Groups are closed to start with. The page's job on arrival is to show the
 * shape of the backlog — which gaps there are and how many of each — not to
 * open two hundred lines of it; opening one is a click.
 *
 * Setting an item aside is optimistic. It is a hint, not a transaction: the row
 * leaves the list at once and the server catches up, and if it fails the item
 * comes back with a word about why.
 */
export default function TodoList({
  groups,
  recipeCount,
  ingredientCount,
}: {
  groups: TodoGroup[];
  recipeCount: number;
  ingredientCount: number;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showSetAside, setShowSetAside] = useState<Record<string, boolean>>({});
  // Keys the server has not confirmed yet, hidden (or restored) in the meantime.
  const [pending, setPending] = useState<Record<string, 'aside' | 'back'>>({});

  async function move(key: string, dismissed: boolean) {
    setPending((p) => ({ ...p, [key]: dismissed ? 'aside' : 'back' }));
    try {
      const res = await fetch('/api/todos/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, dismissed }),
      });
      if (!res.ok) throw new Error('request failed');
      router.refresh();
    } catch {
      setPending((p) => {
        const next = { ...p };
        delete next[key];
        return next;
      });
      toast.error(dismissed ? 'Could not set that aside' : 'Could not put that back');
    }
  }

  // Counted here rather than on the server so the tally moves with the list.
  // Setting something aside should take it off the total in the same instant it
  // leaves its group, not one page load later.
  const open = groups.reduce(
    (n, g) => n + g.items.filter((i) => pending[i.key] !== 'aside').length,
    0
  );
  const setAside = groups.reduce(
    (n, g) =>
      n +
      g.dismissed.filter((i) => pending[i.key] !== 'back').length +
      g.items.filter((i) => pending[i.key] === 'aside').length,
    0
  );

  return (
    <>
      <div className="mt-8 flex items-baseline gap-x-6 gap-y-1 flex-wrap text-[12.5px] text-text-secondary tabular-nums">
        <span className="text-text text-[15px]">
          {open === 0 ? 'Nothing outstanding' : `${open} loose ${open === 1 ? 'end' : 'ends'}`}
        </span>
        {setAside > 0 && <span>{setAside} set aside</span>}
        <span>
          across {recipeCount} recipes and {ingredientCount} ingredients
        </span>
      </div>

      <div className="mt-12 flex flex-col">
      {groups.map((group) => {
        // Honour the optimistic moves before the refresh lands.
        const items = group.items.filter((i) => pending[i.key] !== 'aside');
        const aside = [
          ...group.dismissed.filter((i) => pending[i.key] !== 'back'),
          ...group.items.filter((i) => pending[i.key] === 'aside'),
        ];
        const isOpen = !!expanded[group.id];
        const clear = items.length === 0;

        return (
          <section key={group.id} className="border-b border-border">
            <button
              onClick={() => setExpanded((o) => ({ ...o, [group.id]: !o[group.id] }))}
              aria-expanded={isOpen}
              className="w-full text-left py-5 grid grid-cols-[1fr_auto] gap-5 items-baseline group"
              disabled={clear && aside.length === 0}
            >
              <div>
                <span
                  className={`text-[17px] ${
                    clear ? 'text-text-secondary' : 'group-hover:underline underline-offset-4'
                  }`}
                >
                  {group.title}
                </span>
                <span className="block max-w-[64ch] text-[13px] leading-relaxed text-text-secondary mt-1.5">
                  {group.blurb}
                </span>
              </div>
              <span className="text-[10.5px] uppercase tracking-[0.12em] text-text-secondary tabular-nums whitespace-nowrap">
                {clear ? (aside.length > 0 ? 'set aside' : 'clear') : items.length}
              </span>
            </button>

            {isOpen && (
              <div className="pb-6">
                <ul className="flex flex-col m-0 p-0 list-none">
                  {items.map((item) => (
                    <Row key={item.key} item={item} action="Set aside" onAction={() => move(item.key, true)} />
                  ))}
                </ul>

                {aside.length > 0 && (
                  <div className="mt-5">
                    <button
                      onClick={() => setShowSetAside((s) => ({ ...s, [group.id]: !s[group.id] }))}
                      className="text-[12px] text-text-secondary hover:text-text underline underline-offset-4"
                    >
                      {showSetAside[group.id] ? 'Hide' : 'Show'} {aside.length} set aside
                    </button>
                    {showSetAside[group.id] && (
                      <ul className="flex flex-col m-0 mt-2 p-0 list-none">
                        {aside.map((item) => (
                          <Row
                            key={item.key}
                            item={item}
                            muted
                            action="Put back"
                            onAction={() => move(item.key, false)}
                          />
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
      </div>
    </>
  );
}

function Row({
  item,
  action,
  onAction,
  muted = false,
}: {
  item: TodoItem;
  action: string;
  onAction: () => void;
  muted?: boolean;
}) {
  return (
    <li className="grid grid-cols-[1fr_auto] gap-4 items-baseline py-2 border-t border-border">
      <Link href={item.href} className={`group min-w-0 ${muted ? 'text-text-secondary' : ''}`}>
        <span className="text-[15px] group-hover:underline underline-offset-4">{item.label}</span>
        {item.detail && (
          <span className="block text-[12.5px] text-text-secondary mt-0.5">{item.detail}</span>
        )}
      </Link>
      <button
        onClick={onAction}
        className="text-[11px] uppercase tracking-[0.1em] text-text-secondary hover:text-text underline underline-offset-4 whitespace-nowrap"
      >
        {action}
      </button>
    </li>
  );
}
