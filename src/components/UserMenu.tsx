'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { UserRound } from 'lucide-react';

/**
 * Who you are signed in as, and the way out.
 *
 * Small on purpose: a cookbook with three accounts does not need a profile
 * page. The owner gets a way through to Accounts; everyone gets a way to sign
 * out, which before now did not exist at all because there was nobody to be.
 */
export default function UserMenu({ name, role }: { name: string; role: 'owner' | 'member' }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await fetch('/api/auth', { method: 'DELETE' });
    } finally {
      // A full load, not a router push: the cookie is gone and every cached
      // server component on this page was rendered for somebody.
      window.location.href = '/login';
    }
  };

  return (
    <div ref={wrap} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Signed in as ${name}`}
        aria-expanded={open}
        title={name}
        className="p-1.5 text-text-secondary hover:text-text transition-colors"
      >
        <UserRound size={18} strokeWidth={1.8} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 min-w-[11rem] bg-white border border-border shadow-sm">
          <p className="px-4 py-3 text-sm text-text border-b border-border truncate">{name}</p>
          {/* Everyone's own details -- name, username, password. */}
          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            className="block px-4 py-2.5 text-sm text-text hover:bg-background transition-colors"
          >
            Your account
          </Link>
          {role === 'owner' && (
            <Link
              href="/accounts"
              onClick={() => setOpen(false)}
              className="block px-4 py-2.5 text-sm text-text hover:bg-background transition-colors"
            >
              Accounts
            </Link>
          )}
          <button
            onClick={signOut}
            disabled={signingOut}
            className="block w-full text-left px-4 py-2.5 text-sm text-text hover:bg-background transition-colors disabled:opacity-50"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  );
}
