'use server';
// Admin unlock (a fresh emailed code, valid 8 hours) and "sign out everywhere".
import { createHash, randomInt } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_UNLOCK, ADMIN_UNLOCK_HOURS, SESSION, adminUnlockCookie, getUser, saveUser, sessionUser } from '@/lib/users';
import { COOKIE } from '@/lib/access';
import { redis, safePath, tooMany } from '@/lib/store';
import { noticeEmail, sendEmail } from '@/lib/email';
import { alertsTo, teamAlert } from '@/lib/alerts';
import { logAdmin, whoIs } from '@/lib/adminlog';
import { can } from '@/lib/permissions';

const CODE = (id: string) => `admin-code:${id}`;
const hash = (id: string, code: string) => createHash('sha256').update(`${id}:${code}`).digest('hex');
const nextOf = (f: FormData) => { const n = safePath(String(f.get('next') ?? ''), '/admin'); return n.startsWith('/admin') && !n.startsWith('/admin/unlock') ? n : '/admin'; };
const back = (next: string, q: string) => `/admin/unlock?next=${encodeURIComponent(next)}&${q}`;

async function lockedAdmin() {
  const u = await sessionUser();
  if (!u) redirect('/login?next=/admin');
  if (!u.adminLocked) redirect(can(u, 'reporting.view') ? '/admin' : '/account');
  return u;
}

export async function sendAdminCode(f: FormData) {
  const u = await lockedAdmin(), next = nextOf(f);
  if (await tooMany(`admin-code-send:${u.id}`, 5, 3600)) redirect(back(next, 'err=toomany'));
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await redis('SET', CODE(u.id), JSON.stringify({ h: hash(u.id, code), tries: 0 }), 'EX', 600);
  const m = noticeEmail({
    heading: 'Your Admin code',
    paras: [`Your code to open Admin is ${code.slice(0, 3)} ${code.slice(3)}.`, 'It works for 10 minutes. If you didn’t try to open Admin just now, someone may have your sign-in: use “Sign out everywhere” on your account page and tell the team.'],
  });
  await sendEmail({ to: u.email, subject: 'Your Admin code for The Events Guy', text: m.text, html: m.html, tag: 'login' });
  redirect(back(next, 'sent=1'));
}

export async function verifyAdminCode(f: FormData) {
  const u = await lockedAdmin(), next = nextOf(f);
  const code = String(f.get('code') ?? '').replace(/\D/g, '').slice(0, 6);
  const raw = await redis<string | null>('GET', CODE(u.id));
  if (!raw) redirect(back(next, 'err=expired'));
  const rec = JSON.parse(raw!) as { h: string; tries: number };
  if (rec.tries >= 5) { await redis('DEL', CODE(u.id)); redirect(back(next, 'err=toomany')); }
  if (code.length !== 6 || hash(u.id, code) !== rec.h) {
    rec.tries++; await redis('SET', CODE(u.id), JSON.stringify(rec), 'KEEPTTL');
    redirect(back(next, `sent=1&err=wrong&left=${5 - rec.tries}`));
  }
  await redis('DEL', CODE(u.id));
  const c = adminUnlockCookie(u);
  (await cookies()).set(c.name, c.value, c.options);
  const h = await headers();
  const place = [h.get('x-vercel-ip-city'), h.get('x-vercel-ip-country')].filter(Boolean).map(x => decodeURIComponent(x!)).join(', ') || 'unknown location';
  const ua = h.get('user-agent') ?? '';
  const device = `${/iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Other device'}, ${/Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'browser'}`;
  await logAdmin(u, 'Opened Admin', `${place} · ${device}`);
  await teamAlert(alertsTo(), `Admin sign-in: ${whoIs(u)}`, [
    `${whoIs(u)} opened Admin with a fresh code.`,
    `When: ${new Date().toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}`,
    `Where (approximate): ${place}`, `Device: ${device}`,
    `Unlocked for ${ADMIN_UNLOCK_HOURS} hours. If this wasn’t expected, use “End all sessions” for this account in Admin → Users.`,
  ]).catch(() => {});
  redirect(next);
}

/** End every session for your own account, on every device (this one included). */
export async function signOutEverywhere() {
  const s = await sessionUser();
  if (!s) redirect('/login');
  const u = await getUser(s.id);
  if (u) await saveUser({ ...u, sv: (u.sv ?? 0) + 1 });
  if (s.adminLocked || can(s, 'reporting.view')) await logAdmin(s, 'Signed out everywhere');
  const jar = await cookies(); jar.delete(SESSION); jar.delete(ADMIN_UNLOCK); jar.delete(COOKIE);
  redirect('/?signedout=all');
}

/** Admin: end every session for another account (lost laptop, suspicious sign-in). */
export async function endSessionsFor(f: FormData) {
  const a = await sessionUser();
  if (!a) redirect('/login?next=/admin');
  if (a.adminLocked) redirect('/admin/unlock?next=/admin%3Ftab%3Dusers');
  if (!can(a, 'users.manage')) redirect('/account');
  const t = await getUser(String(f.get('id') ?? ''));
  if (t) { await saveUser({ ...t, sv: (t.sv ?? 0) + 1 }); await logAdmin(a, 'Ended all sessions', whoIs(t)); }
  redirect(`/admin?tab=users&q=${encodeURIComponent(String(f.get('q') ?? ''))}&done=sessions`);
}
