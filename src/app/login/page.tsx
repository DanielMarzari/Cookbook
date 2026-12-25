'use client';

import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

/**
 * Where to go after signing in.
 *
 * Only a path on this site, and never one starting with "//" -- that is a
 * protocol-relative URL, and honouring it would turn the login page into an
 * open redirect that sends people to someone else's host wearing this one's
 * address.
 */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

function LoginForm() {
  const next = safeNext(useSearchParams().get('next'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error || 'That username and password do not match');
        setPassword('');
        return;
      }

      // Full page reload ensures the new cookie is sent on the next request
      window.location.href = next;
    } catch (err) {
      setError('Could not reach the server. Try again.');
      console.error('Login error:', err);
      setPassword('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6">
      <div className="w-full max-w-xs">
        <div className="mb-10">
          <h1 className="text-2xl text-text mb-1">Cookbook</h1>
          <p className="text-sm text-text-secondary">Sign in to your kitchen.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="username" className="block text-xs uppercase tracking-wide text-text-secondary mb-2">
              Username
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
              className="w-full border-b border-border bg-transparent py-2 text-text focus:outline-none focus:border-text disabled:opacity-50"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs uppercase tracking-wide text-text-secondary mb-2">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="w-full border-b border-border bg-transparent py-2 text-text focus:outline-none focus:border-text disabled:opacity-50"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2">
              <AlertCircle size={16} strokeWidth={1.8} className="text-text mt-0.5 shrink-0" />
              <p className="text-sm text-text">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !username || !password}
            className="text-sm text-text underline underline-offset-4 hover:no-underline disabled:opacity-40 disabled:no-underline"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="text-xs text-text-secondary mt-12 leading-relaxed">
          Accounts here are by invitation. If you were sent a link, open that instead.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  // useSearchParams needs a Suspense boundary above it.
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
