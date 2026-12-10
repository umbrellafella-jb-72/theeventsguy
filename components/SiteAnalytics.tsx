'use client';
// Vercel Web Analytics: cookieless page counts (visitors are a daily-reset hash, nothing stored on
// the device). Before anything is sent we drop the part of the address after "?" or "#" (it can hold
// sign-in tokens or an email typed into an Admin search), and we skip private pages entirely.
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';

const PRIVATE = /^\/(admin|portal|account|login|welcome|demo|api|unsubscribe|unsubscribed|restore)(\/|$)/;

/** What we let Vercel see: no private pages, and no "?" or "#" part of any address. */
export function scrub(e: BeforeSendEvent): BeforeSendEvent | null {
  try {
    const u = new URL(e.url);
    if (PRIVATE.test(u.pathname)) return null;
    u.search = ''; u.hash = '';
    return { ...e, url: u.toString() };
  } catch { return null; }
}

export function SiteAnalytics() {
  return (
    <Analytics beforeSend={scrub} />
  );
}
