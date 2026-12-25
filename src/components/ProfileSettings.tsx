'use client';

import { useState } from 'react';

interface Me {
  id: string;
  username: string;
  display_name: string;
  role: string;
}

const label = 'block text-xs uppercase tracking-wide text-text-secondary mb-2';
const field =
  'w-full border-b border-border bg-transparent py-2 text-text focus:outline-none focus:border-text disabled:opacity-50';
const action =
  'text-sm text-text underline underline-offset-4 hover:no-underline disabled:opacity-40 disabled:no-underline';

export default function ProfileSettings({ me }: { me: Me }) {
  const [user, setUser] = useState(me);

  const [displayName, setDisplayName] = useState(me.display_name);
  const [username, setUsername] = useState(me.username);
  const [usernamePassword, setUsernamePassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<Record<string, string>>({});

  const send = async (key: string, body: Record<string, string>, done: (u: Me, r: Response, j: Record<string, unknown>) => string) => {
    setBusy(key);
    setFailed((f) => ({ ...f, [key]: '' }));
    setSaid((s) => ({ ...s, [key]: '' }));
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFailed((f) => ({ ...f, [key]: (json.error as string) || 'Could not save that.' }));
        return;
      }
      setUser(json.user);
      setSaid((s) => ({ ...s, [key]: done(json.user, res, json) }));
    } catch {
      setFailed((f) => ({ ...f, [key]: 'Could not reach the server.' }));
    } finally {
      setBusy(null);
    }
  };

  const note = (key: string) =>
    failed[key] ? (
      <p className="text-sm text-text mt-3">{failed[key]}</p>
    ) : said[key] ? (
      <p className="text-sm text-text-secondary mt-3">{said[key]}</p>
    ) : null;

  return (
    <div className="space-y-16">
      <section>
        <h2 className="text-xs uppercase tracking-wide text-text-secondary mb-4">Your name</h2>
        <p className="text-sm text-text-secondary leading-relaxed mb-6 max-w-prose">
          How you are named around the site — on your account, and on any version you send back to
          somebody else&rsquo;s recipe.
        </p>
        <form
          className="flex items-end gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            send('name', { display_name: displayName }, (u) => `Saved. You are ${u.display_name}.`);
          }}
        >
          <div className="flex-1 max-w-sm">
            <label htmlFor="display_name" className={label}>
              Name
            </label>
            <input
              id="display_name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={busy === 'name'}
              className={field}
            />
          </div>
          <button
            type="submit"
            disabled={busy === 'name' || !displayName.trim() || displayName === user.display_name}
            className={`${action} pb-2`}
          >
            {busy === 'name' ? 'Saving…' : 'Save'}
          </button>
        </form>
        {note('name')}
      </section>

      <section>
        <h2 className="text-xs uppercase tracking-wide text-text-secondary mb-4">
          Your username
        </h2>
        <p className="text-sm text-text-secondary leading-relaxed mb-6 max-w-prose">
          What you type to sign in. Capitals and spaces are ignored, so{' '}
          <span className="text-text">D Marzari</span> and{' '}
          <span className="text-text">dmarzari</span> are the same name. Changing it asks for your
          password, because getting it wrong would leave you locked out of an account that still
          works — and it does not sign you out.
        </p>
        <form
          className="space-y-5 max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            send(
              'username',
              { username, current_password: usernamePassword },
              (u) => `Saved. Sign in as ${u.username} from now on.`
            ).then(() => setUsernamePassword(''));
          }}
        >
          <div>
            <label htmlFor="username" className={label}>
              Username
            </label>
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              disabled={busy === 'username'}
              className={field}
            />
          </div>
          <div>
            <label htmlFor="username_password" className={label}>
              Your current password
            </label>
            <input
              id="username_password"
              type="password"
              value={usernamePassword}
              onChange={(e) => setUsernamePassword(e.target.value)}
              autoComplete="current-password"
              disabled={busy === 'username'}
              className={field}
            />
          </div>
          <button
            type="submit"
            disabled={
              busy === 'username' ||
              !username.trim() ||
              !usernamePassword ||
              username.toLowerCase().replace(/\s+/g, '') === user.username
            }
            className={action}
          >
            {busy === 'username' ? 'Saving…' : 'Change username'}
          </button>
        </form>
        {note('username')}
      </section>

      <section>
        <h2 className="text-xs uppercase tracking-wide text-text-secondary mb-4">Your password</h2>
        <p className="text-sm text-text-secondary leading-relaxed mb-6 max-w-prose">
          At least eight characters. Changing it signs out anywhere else you are still signed in,
          and leaves you signed in here.
        </p>
        <form
          className="space-y-5 max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (newPassword !== confirmPassword) {
              setFailed((f) => ({ ...f, password: 'Those two do not match.' }));
              return;
            }
            send(
              'password',
              { current_password: currentPassword, new_password: newPassword },
              () => 'Saved. Anywhere else you were signed in has been signed out.'
            ).then(() => {
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
            });
          }}
        >
          <div>
            <label htmlFor="current_password" className={label}>
              Current password
            </label>
            <input
              id="current_password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              disabled={busy === 'password'}
              className={field}
            />
          </div>
          <div>
            <label htmlFor="new_password" className={label}>
              New password
            </label>
            <input
              id="new_password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              disabled={busy === 'password'}
              className={field}
            />
          </div>
          <div>
            <label htmlFor="confirm_password" className={label}>
              New password again
            </label>
            <input
              id="confirm_password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={busy === 'password'}
              className={field}
            />
          </div>
          <button
            type="submit"
            disabled={busy === 'password' || !currentPassword || newPassword.length < 8}
            className={action}
          >
            {busy === 'password' ? 'Saving…' : 'Change password'}
          </button>
        </form>
        {note('password')}
      </section>
    </div>
  );
}
