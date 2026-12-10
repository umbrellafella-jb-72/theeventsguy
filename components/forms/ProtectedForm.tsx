'use client';
// A public form protected by Vercel BotID (invisible, no Google, no cookies of ours). BotID adds its
// check to requests the page sends itself, so on submit we send the form in the background and then
// go to the page the server answers with (the same thank-you or error page as before). If anything
// goes wrong with sending that way, we fall back to an ordinary form submission.
import { useRef, useState, type ReactNode } from 'react';

export function ProtectedForm({ className, children, id, to = '/api/apply' }: { className?: string; children: ReactNode; id?: string; to?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  const [error, setError] = useState('');
  return (
    <form ref={ref} id={id} className={className} action={to} method="post"
      onSubmit={async e => {
        e.preventDefault();
        if (sending.current) return; sending.current = true; setError('');
        const f = ref.current!; const btn = f.querySelector<HTMLButtonElement>('button[type=submit]');
        const label = btn?.textContent ?? '';
        if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
        try {
          const res = await fetch(to, { method: 'POST', body: new FormData(f), headers: { 'x-eg-form': 'fetch' }, credentials: 'same-origin' });
          const data = res.ok ? await res.json().catch(() => null) as { next?: string } | null : null;
          if (data?.next) {
            const next = new URL(data.next, window.location.href);
            if (!next.hash) { const anchor = f.closest('[id]')?.id; if (anchor) next.hash = anchor; }
            window.location.assign(next.toString());
            return;
          }
          throw new Error(`status ${res.status}`);
        } catch {
          // Couldn't send in the background (a blocker, or the network): send the form the ordinary way
          // and let the server decide. If it still can't go, the browser shows its own error page.
          if (navigator.onLine === false) {
            sending.current = false;
            if (btn) { btn.disabled = false; btn.textContent = label; }
            setError('You seem to be offline. Please check your connection and try again.');
            return;
          }
          HTMLFormElement.prototype.submit.call(f);
        }
      }}>
      {children}
      {error && <p className="note banner error" role="alert">{error}</p>}
    </form>
  );
}
