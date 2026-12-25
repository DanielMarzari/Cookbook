'use client';

import { useState } from 'react';
import { AlertCircle } from 'lucide-react';

export default function JoinForm({ token }: { token: string }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mismatch = confirm.length > 0 && password !== confirm;
  const tooShort = password.length > 0 && password.length < 8;
  const ready = username.trim().length > 0 && password.length >= 8 && password === confirm;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready) return;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, username, password }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error || 'Could not create the account.');
        return;
      }

      window.location.href = '/';
    } catch (err) {
      setError('Could not reach the server. Try again.');
      console.error('Join error:', err);
    } finally {
      setLoading(false);
    }
  };

  const field = 'w-full border-b border-border bg-transparent py-2 text-text focus:outline-none focus:border-text disabled:opacity-50';
  const label = 'block text-xs uppercase tracking-wide text-text-secondary mb-2';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="username" className={label}>
          Choose a username
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          disabled={loading}
          className={field}
          autoFocus
        />
      </div>

      <div>
        <label htmlFor="password" className={label}>
          Choose a password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
          className={field}
        />
        {tooShort && <p className="text-xs text-text-secondary mt-2">At least 8 characters.</p>}
      </div>

      <div>
        <label htmlFor="confirm" className={label}>
          And again
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          disabled={loading}
          className={field}
        />
        {mismatch && <p className="text-xs text-text-secondary mt-2">These two do not match.</p>}
      </div>

      {error && (
        <div className="flex items-start gap-2">
          <AlertCircle size={16} strokeWidth={1.8} className="text-text mt-0.5 shrink-0" />
          <p className="text-sm text-text">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !ready}
        className="text-sm text-text underline underline-offset-4 hover:no-underline disabled:opacity-40 disabled:no-underline"
      >
        {loading ? 'Creating your kitchen…' : 'Create my account'}
      </button>
    </form>
  );
}
