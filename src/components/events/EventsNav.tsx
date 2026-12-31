'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Section nav, in the same idiom as the charcuterie row: text, with the active
 *  item marked by an underline rather than a filled pill.
 *
 *  A dinner's own page is a drill-down rather than a third tab, so it reads as
 *  Dinners — the segment there is a uuid, and anything that isn't `guests` is
 *  somewhere under the dinners side of the section. */
export default function EventsNav() {
  const pathname = usePathname();
  const active = pathname.split('/')[2] === 'guests' ? 'guests' : '';

  const items = [
    { slug: '', label: 'Dinners' },
    { slug: 'guests', label: 'Guests' },
  ];

  return (
    <nav className="mt-8 mb-2 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border pb-3 text-sm">
      {items.map((item) => {
        const isActive = active === item.slug;
        return (
          <Link
            key={item.slug || 'dinners'}
            href={`/events${item.slug ? `/${item.slug}` : ''}`}
            className={`pb-0.5 border-b transition-colors ${
              isActive
                ? 'border-text text-text'
                : 'border-transparent text-text-secondary hover:border-text hover:text-text'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
