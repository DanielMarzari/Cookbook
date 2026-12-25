'use client';

import { useState } from 'react';
import { toast } from '@/lib/toast';

/**
 * Only appears on a recipe that came from somebody else's cookbook.
 *
 * Sending is a decision, not a side effect of saving: your copy is yours to
 * change, and halving the sugar on a Tuesday is not a proposal. Pressing this
 * puts a branch beside their original — labelled with your name, never over
 * the top of it.
 */
export default function SendVersionBack({ recipeId }: { recipeId: string }) {
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    try {
      const res = await fetch(`/api/recipes/${recipeId}/send-back`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error || 'Could not send that version.');
        return;
      }
      toast.success(
        body.updated
          ? 'Updated your version in their cookbook'
          : 'Sent — it shows up as a branch on their recipe'
      );
    } catch {
      toast.error('Could not reach the server.');
    } finally {
      setSending(false);
    }
  };

  return (
    <button
      onClick={send}
      disabled={sending}
      title="Put your version beside the original, as a branch"
      className="tlink text-text-secondary hover:text-text disabled:opacity-50"
    >
      {sending ? 'Sending…' : 'Send my version'}
    </button>
  );
}
