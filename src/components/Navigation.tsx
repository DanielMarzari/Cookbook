'use client';

import {
  BookOpen,
  Grape,
  Plus,
  ChefHat,
  Leaf,
  ShoppingCart,
  Heart,
  Library,
  CalendarDays,
  Sparkles,
  Sprout,
  Search,
  Ruler,
  Bookmark,
  Utensils,
  ListChecks,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCookbookStore } from '@/lib/store';
import UserMenu from '@/components/UserMenu';

// The to-do page is a tool rather than a section of the cookbook, and the
// labelled row above is already full at 1024px. It lives with search and add,
// where it is visible at every width instead of scrolled out of the row.
const navItems = [
  { icon: BookOpen, label: 'Recipes', href: '/' },
  { icon: CalendarDays, label: 'Planner', href: '/planner' },
  { icon: Utensils, label: 'Dinners', href: '/events' },
  { icon: Sparkles, label: 'Flavor Lab', href: '/flavor' },
  { icon: Bookmark, label: 'Inspiration', href: '/inspiration' },
  { icon: Sprout, label: 'Seasonal', href: '/seasonal' },
  { icon: Grape, label: 'Charcuterie', href: '/charcuterie' },
  { icon: ChefHat, label: 'Techniques', href: '/techniques' },
  { icon: Ruler, label: 'Canon', href: '/canon' },
  { icon: Leaf, label: 'Ingredients', href: '/ingredients' },
  { icon: ShoppingCart, label: 'Grocery', href: '/grocery' },
  { icon: Library, label: 'Cookbooks', href: '/collections' },
];

// What an invited account gets: the five sections a second cook uses, each
// isolated to them. The rest -- the ingredient library, the flavour work, the
// canon, the techniques, the owner's own cookbooks and sources -- is reference
// and workbench, and stays with the keeper of the library.
//
// The proxy enforces this; the nav only agrees with it. Filtering here is so a
// member is not shown a door that opens onto a redirect.
const MEMBER_HREFS = new Set(['/', '/planner', '/events', '/charcuterie', '/grocery', '/collections']);

export default function Navigation({
  role = 'owner',
  displayName = '',
}: {
  role?: 'owner' | 'member';
  displayName?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const setFilters = useCookbookStore((state) => state.setFilters);

  const isOwner = role === 'owner';
  const items = isOwner ? navItems : navItems.filter((i) => MEMBER_HREFS.has(i.href));

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  // The invitation is sent to people who have no account here and no reason to
  // see the cookbook's navigation. It is one page, and this is the whole of it.
  // A shared recipe is the same: one page, and it has to print clean.
  //
  // Signing in and accepting an invitation happen before there is anyone to
  // navigate as, so those two stand alone as well.
  if (
    pathname.startsWith('/e/') ||
    pathname.startsWith('/r/') ||
    pathname.startsWith('/p/') ||
    // The owner's own printout is the same sheet, and prints the same way.
    /^\/recipes\/[^/]+\/print$/.test(pathname) ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/join/')
  ) {
    return null;
  }

  const focusSearch = () => {
    // Jump to the recipes page and focus its search field.
    if (pathname !== '/') {
      router.push('/');
      setFilters({ search: '' });
    }
    setTimeout(() => {
      document.getElementById('recipe-search')?.focus();
    }, 60);
  };

  return (
    <>
      {/* Top header — all viewports; links hidden on small screens */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-border">
        <div className="max-w-7xl mx-auto px-4 md:px-8 flex items-center gap-8 h-[60px]">
          <Link href="/" className="flex items-center gap-2 text-[17px] tracking-tight text-text shrink-0">
            {/* A plate seen from above: the rim and the well. */}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="4.6" />
            </svg>
            cookbook
          </Link>

          {/* The row has outgrown a 1024px window. It scrolls rather than pushing
              search, to-do and add off the edge; the bar for it is hidden,
              since a hairline design has no room for eight grey pixels. */}
          <nav className="hidden md:flex items-center gap-6 text-sm min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`pb-0.5 border-b transition-colors whitespace-nowrap ${
                  isActive(item.href)
                    ? 'border-text text-text'
                    : 'border-transparent text-text hover:border-text'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-4 shrink-0">
            <button
              onClick={focusSearch}
              aria-label="Search recipes"
              className="p-1.5 text-text hover:text-text-secondary transition-colors"
            >
              <Search size={17} strokeWidth={1.8} />
            </button>
            {isOwner && (
              <Link
                href="/todo"
                aria-label="To-do"
                title="To-do"
                className={`p-1.5 transition-colors ${
                  isActive('/todo') ? 'text-text' : 'text-text-secondary hover:text-text'
                }`}
              >
                <ListChecks size={18} strokeWidth={1.8} />
              </Link>
            )}
            <Link
              href="/add-recipe"
              aria-label="Add recipe"
              className="p-1.5 text-text hover:text-text-secondary transition-colors"
            >
              <Plus size={18} strokeWidth={1.8} />
            </Link>
            <UserMenu name={displayName || 'Signed in'} role={role} />
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-border z-50">
        <div className="flex items-center justify-around">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex-1 flex flex-col items-center justify-center py-2.5 px-1 transition-colors ${
                  active ? 'text-text' : 'text-text-secondary'
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2 : 1.6} className="mb-0.5" />
                <span className={`text-[10px] truncate max-w-full px-1 ${active ? 'underline underline-offset-2' : ''}`}>
                  {item.label.split(' ')[0]}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
