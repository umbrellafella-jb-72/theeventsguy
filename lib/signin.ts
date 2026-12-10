// Finishing a sign-in, from either the emailed link (on any device) or the 6-digit code typed on
// the device that asked for it. Both are single use and last 30 minutes.
import { createHash, randomInt, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { COOKIE, accessCookie, sign, verify } from './access';
import { ensureUser, isMember, saveUser, sessionCookie, userQuarter } from './users';
import { refreshMembership } from './membership';
import { setMarketing } from './marketing';
import { claimOnce, del, getJSON, redis, safePath } from './store';

export const PENDING = 'eg_pending';
const TTL = 30 * 60, MAX_TRIES = 5;
// hs/links: every code and link sent for this address in the last 30 minutes (newest first, up to 3),
// so asking twice (or a double tap) never makes the first email's code stop working.
type Pending = { h?: string; hs?: string[]; tries: number; next: string; news: boolean; name: string | null; link?: string; links?: string[] };
const K = (email: string) => `logincode:${email}`;
const hash = (email: string, code: string) => createHash('sha256').update(`${process.env.ACCESS_SECRET}:${email}:${code}`).digest('hex');

/** A new 6-digit code for this address (replacing any earlier one). */
export async function newLoginCode(email: string, o: { next: string; news: boolean; name: string | null; link?: string }): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const prev = await pendingFor(email);
  const hs = [hash(email, code), ...(prev?.hs ?? (prev?.h ? [prev.h] : []))].slice(0, 3);
  const links = [...(o.link ? [o.link] : []), ...(prev?.links ?? (prev?.link ? [prev.link] : []))].slice(0, 3);
  // A new code resets the wrong-code count; sending is itself limited to 5 an address per 15 minutes.
  await redis('SET', K(email), JSON.stringify({ hs, links, tries: 0, next: o.next, news: o.news, name: o.name ?? prev?.name ?? null } satisfies Pending), 'EX', TTL);
  return code;
}
/** Extra details from the sign-in form (name, roundup tick) for whichever way they finish. */
export async function pendingFor(email: string) { return getJSON<Pending>(K(email)).catch(() => null); }

export type CodeResult = { ok: true; p: Pending } | { ok: false; why: 'expired' | 'bad' | 'locked'; left?: number };
export async function checkLoginCode(email: string, code: string): Promise<CodeResult> {
  const p = await pendingFor(email);
  if (!p) return { ok: false, why: 'expired' };
  if (p.tries >= MAX_TRIES) return { ok: false, why: 'locked' };
  const a = Buffer.from(hash(email, code.replace(/\D/g, '')));
  const match = (p.hs ?? (p.h ? [p.h] : [])).some(h => { const b = Buffer.from(h); return a.length === b.length && timingSafeEqual(a, b); });
  if (match) {
    await del(K(email));
    // the emailed buttons can't be used after the code
    for (const l of p.links ?? (p.link ? [p.link] : [])) await claimOnce(`login-used:${l}`, 3600);
    return { ok: true, p };
  }
  const tries = p.tries + 1;
  await redis('SET', K(email), JSON.stringify({ ...p, tries }), 'KEEPTTL');
  return tries >= MAX_TRIES ? { ok: false, why: 'locked' } : { ok: false, why: 'bad', left: MAX_TRIES - tries };
}

export const pendingCookie = (email: string) => ({ name: PENDING, value: sign({ c: email, e: Math.floor(Date.now() / 1000) + TTL, t: 'pending' }), options: { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/', maxAge: TTL } });
export const pendingEmail = (raw: string | undefined) => verify(raw, 'pending')?.c ?? null;

/** Sign the person in and send them on. */
export async function completeSignIn(base: string, email: string, o: { next?: string | null; news?: boolean; name?: string | null }) {
  let u = await ensureUser(email, { lastLogin: new Date().toISOString() });
  if (u.status !== 'active') return NextResponse.redirect(`${base}/login?suspended=1`, 303);
  if (o.name && !u.name) u = await saveUser({ ...u, name: o.name });
  u = await refreshMembership(u);
  if (o.news) await setMarketing(u.email, true, 'Sign-in form (confirmed by email)').catch(() => null);
  await del(K(email)).catch(() => null); // the code can't be used after the link, or the other way round
  const res = NextResponse.redirect(`${base}${safePath(o.next)}`, 303);
  const s = sessionCookie(u.id, u.sv ?? 0); res.cookies.set(s.name, s.value, s.options);
  // The device's membership pass always matches the account signing in: a pass left on this browser
  // by someone else's membership (or an earlier test checkout) is removed for a free account.
  if (isMember(u) && u.customer) { const c = accessCookie(u.customer, u.paidUntil, userQuarter(u)); res.cookies.set(c.name, c.value, c.options); }
  else res.cookies.delete(COOKIE);
  res.cookies.delete(PENDING);
  return res;
}

/** Email a sign-in code and button to this address. Returns whether it went, and the cookie that
 *  lets this browser enter the code. Used by the sign-in form and after checkout. */
export async function emailSignIn(base: string, email: string, o: { next: string; news?: boolean; name?: string | null }) {
  const { loginToken } = await import('./users');
  const { renderNotice } = await import('./templates');
  const { sendEmail } = await import('./email');
  const token = loginToken(email);
  const code = await newLoginCode(email, { next: o.next, news: Boolean(o.news), name: o.name ?? null, link: token.split('.')[1] });
  const link = `${base}/api/login/verify?token=${encodeURIComponent(token)}&next=${encodeURIComponent(o.next)}${o.news ? '&news=1' : ''}`;
  const m = await renderNotice('login', { code: `${code.slice(0, 3)} ${code.slice(3)}` }, link);
  // Never put the code in the subject: it would show on lock screens, inbox previews and the admin log.
  const subject = m.subject.includes(code.slice(0, 3)) ? 'Your sign-in code for The Events Guy' : m.subject;
  const sent = await sendEmail({ to: email, subject, text: m.text, html: m.html, tag: 'login' });
  if (!sent && process.env.NODE_ENV !== 'production') console.log(`[login] sign-in link for ${email}: ${link} (code ${code})`);
  return { sent, cookie: pendingCookie(email) };
}
