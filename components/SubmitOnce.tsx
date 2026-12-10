'use client';
import { useEffect } from 'react';

/** Stops a form being sent twice by a second tap while the first is still loading (common on
 *  phones). Applies to every form that posts to the site's own /api/ routes; the button shows
 *  "Please wait…" until the next page loads. Coming back with the Back button re-enables it. */
export function SubmitOnce() {
  useEffect(() => {
    const onSubmit = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (!(f instanceof HTMLFormElement) || f.method.toLowerCase() !== 'post' || !(f.getAttribute('action') || '').startsWith('/api/')) return;
      if (f.dataset.sent) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.defaultPrevented) return; // the form handles it itself (e.g. the BotID-protected forms)
      f.dataset.sent = '1';
      const b = (e.submitter as HTMLButtonElement | null) ?? f.querySelector<HTMLButtonElement>('button[type=submit], button:not([type])');
      // Disable after the browser has read the button's own name/value into the submission.
      if (b) setTimeout(() => { b.dataset.label = b.textContent ?? ''; b.textContent = 'Please wait…'; b.setAttribute('aria-disabled', 'true'); b.disabled = true; }, 0);
    };
    const reset = () => document.querySelectorAll<HTMLFormElement>('form[data-sent]').forEach(f => {
      delete f.dataset.sent;
      f.querySelectorAll<HTMLButtonElement>('button[data-label]').forEach(b => { b.textContent = b.dataset.label ?? ''; b.disabled = false; b.removeAttribute('aria-disabled'); delete b.dataset.label; });
    });
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) reset(); };
    document.addEventListener('submit', onSubmit, true);
    window.addEventListener('pageshow', onShow);
    return () => { document.removeEventListener('submit', onSubmit, true); window.removeEventListener('pageshow', onShow); };
  }, []);
  return null;
}
