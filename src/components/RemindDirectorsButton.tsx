'use client';

import React, { useState } from 'react';
import { BellRing, Check, Loader2 } from 'lucide-react';

/**
 * Admin-only action on a pending leave: Directors decide leave, the Admin can nudge them.
 * Sends an in-app notification + push to every active Director (server limits it to once an hour per request).
 */
export default function RemindDirectorsButton({
  leaveId,
  callerId,
  className = '',
  compact = false,
}: {
  leaveId: string;
  callerId: string;
  className?: string;
  /** Shorter label for tight rows. */
  compact?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const remind = async () => {
    setState('sending');
    setNote(null);
    try {
      const res = await fetch(`/api/leaves/${leaveId}/remind`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caller_id: callerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState('sent');
        setNote({ ok: true, text: 'Directors notified.' });
      } else {
        setState(res.status === 429 ? 'sent' : 'idle');
        setNote({ ok: res.status === 429, text: data.error || 'Could not send the reminder.' });
      }
    } catch {
      setState('idle');
      setNote({ ok: false, text: "Couldn't reach the server. Try again." });
    }
  };

  return (
    <div className={`flex flex-col items-stretch sm:items-end gap-1 ${className}`}>
      <button
        type="button"
        onClick={remind}
        disabled={state !== 'idle'}
        title="Directors approve leave. Send them a reminder to review this request."
        className={`${compact ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm'} rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
          state === 'sent'
            ? 'bg-desk-tealSoft text-desk-tealDark border border-desk-mint cursor-default'
            : 'bg-desk-amber text-desk-ink hover:brightness-95 disabled:opacity-70'
        }`}
      >
        {state === 'sending' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : state === 'sent' ? (
          <Check className="w-4 h-4" />
        ) : (
          <BellRing className="w-4 h-4" />
        )}
        {state === 'sent' ? 'Reminder sent' : compact ? 'Remind' : 'Remind Directors'}
      </button>
      {note && <p className={`text-xs ${note.ok ? 'text-slate-500' : 'text-rose-700'} sm:text-right`}>{note.text}</p>}
    </div>
  );
}
