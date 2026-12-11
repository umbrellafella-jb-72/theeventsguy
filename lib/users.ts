import { cookies } from 'next/headers';
import { sign, verify } from './access';
import { addTo, allIn, getJSON, newId, redis, setJSON, storeReady } from './store';
import { MEMBER_ROLES, type Role } from './permissions';
import { periodWindow, quarterOf, quarterRange } from './release';

export type SavedSearch = { id: string; name: string; query: string; createdAt: string };
export type User = {
  id: string;
  email: string;
  name: string | null;
  roles: Role[];                 // always includes 'registered'
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
  lastLogin: string | null;
  // Membership (Stripe). A free account has no customer.
  customer: string | null;
  paidUntil: number;             // unix seconds; 0 = never paid
  plan?: 'halfyearly' | 'quarterly' | 'yearly' | null;
  periodStart?: number | null;   // unix seconds: start of the current billing period
  // Free-account features
  saved: string[];               // shortlisted event ids
  searches: SavedSearch[];
  prefs: { newEvents: boolean; reminders: boolean };
  roleGrants?: Role[];           // organiser/sponsor given by an admin, so they work without a membership
  sv?: number;                   // session version: "sign out everywhere" adds 1, ending every session
  adminLocked?: boolean;         // never stored: an admin who hasn't confirmed with a fresh code yet
};

export const SESSION = 'eg_session';
export const ADMIN_UNLOCK = 'eg_admin';
export const ADMIN_UNLOCK_HOURS = 8;
const KEY = (id: string) => `user:${id}`;
const EMAIL = (e: string) => `user-email:${e.toLowerCase()}`;
export const normEmail = (e: string) => e.trim().toLowerCase();
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** ADMIN_EMAILS (comma-separated) are made admins when they sign in. */
const adminEmails = () => (process.env.ADMIN_EMAILS || '').split(',').map(normEmail).filter(Boolean);

export async function getUser(id: string): Promise<User | null> {
  const u = await getJSON<User>(KEY(id));
  return u ? { ...u, roles: [...new Set<Role>(['registered', ...u.roles])], saved: u.saved ?? [], searches: u.searches ?? [], prefs: u.prefs ?? { newEvents: true, reminders: true } } : null;
}
export async function userByEmail(email: string): Promise<User | null> {
  const id = await redis<string | null>('GET', EMAIL(normEmail(email)));
  return id ? getUser(id) : null;
}
export async function saveUser(u: User): Promise<User> {
  const { adminLocked: _locked, ...rest } = u;
  const next = { ...rest, updatedAt: new Date().toISOString() };
  await setJSON(KEY(u.id), next);
  await redis('SET', EMAIL(u.email), u.id);
  await addTo('users', u.id);
  return next;
}
/** Remove a placeholder account made for an admin-added speaker (never a real person's sign-in). */
export async function deletePlaceholderUser(u: User): Promise<void> {
  if (!u.email.endsWith('@speakers.theeventsguy.invalid')) return;
  await redis('DEL', KEY(u.id)); await redis('DEL', EMAIL(u.email)); await redis('SREM', 'users', u.id);
}
export async function allUsers(): Promise<User[]> { return allIn<User>('users', KEY); }

/** Find or create the account for an email (sign-in and checkout both use this). */
export async function ensureUser(email: string, init: Partial<User> = {}): Promise<User> {
  const e = normEmail(email);
  const found = await userByEmail(e);
  const admin = adminEmails().includes(e);
  if (found) {
    const roles = admin && !found.roles.includes('admin') ? [...found.roles, 'admin' as Role] : found.roles;
    // A membership's plan and quarter only change with a later paid-until date, so an update about
    // an older subscription can't relabel a newer one.
    const later = (init.paidUntil ?? 0) >= found.paidUntil;
    const p = pick(init); if (!later) { delete p.plan; delete p.periodStart; }
    return saveUser({ ...found, ...p, roles, paidUntil: Math.max(found.paidUntil, init.paidUntil ?? 0) });
  }
  const now = new Date().toISOString();
  return saveUser({
    id: newId('u'), email: e, name: init.name ?? null, roles: admin ? ['registered', 'admin'] : ['registered'], status: 'active',
    createdAt: now, updatedAt: now, lastLogin: null, customer: init.customer ?? null, paidUntil: init.paidUntil ?? 0, plan: init.plan ?? null, periodStart: init.periodStart ?? null,
    saved: [], searches: [], prefs: { newEvents: true, reminders: true },
  });
}
const pick = (o: Partial<User>) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && v !== null && ['name', 'customer', 'lastLogin', 'plan', 'periodStart'].includes(k)));

/** A stored role the account can't use right now (organiser/sponsor without a membership or grant). */
export const roleNeedsMembership = (u: User, r: Role) => MEMBER_ROLES.includes(r) && !isMember(u) && !(u.roleGrants ?? []).includes(r) && !(u.email.endsWith('@demo.theeventsguy.invalid') && u.email.startsWith(`${r}@`));
const isDemo = (email: string) => email.endsWith('@demo.theeventsguy.invalid');
/** Admins are exactly the ADMIN_EMAILS list (plus the demo Admin while demo mode is on). */
export const isAdminEmail = (email: string) => adminEmails().includes(normEmail(email));

/** The signed-in account, or null (signed out, suspended, or accounts not switched on).
 *  An admin who hasn't confirmed with a fresh emailed code in the last 8 hours comes back without
 *  the admin role and with adminLocked set, so every admin check on the site refuses until they do. */
export async function sessionUser(): Promise<User | null> {
  if (!storeReady()) return null;
  const jar = await cookies();
  const tok = verify(jar.get(SESSION)?.value, 'session');
  if (!tok) return null;
  const u = await getUser(tok.c).catch(() => null);
  if (!u || u.status !== 'active') return null;
  if ((tok.v ?? 0) !== (u.sv ?? 0)) return null; // signed out everywhere since this session began
  // Demo accounts (lib/demo.ts) only work while demo mode is on and the site is still gated.
  if (isDemo(u.email) && !((process.env.DEMO_ACCOUNTS || '').trim().replace(/^["']|["']$/g, '').toLowerCase() === 'true' && process.env.SITE_PUBLIC !== 'true')) return null;
  const admin = isDemo(u.email) ? u.roles.includes('admin') : isAdminEmail(u.email);
  // Organiser and sponsor only count for paying members, or where an admin granted them.
  // (The demo Organiser and Sponsor count as approved even if their demo data predates grants.)
  const demoGranted = (r: Role) => isDemo(u.email) && u.email.startsWith(`${r}@`);
  const paidRole = (r: Role) => !MEMBER_ROLES.includes(r) || isMember(u) || (u.roleGrants ?? []).includes(r) || demoGranted(r);
  let roles: Role[] = u.roles.filter(r => r !== 'admin' && paidRole(r));
  if (!admin) return { ...u, roles };
  if (!isDemo(u.email)) {
    const unlock = verify(jar.get(ADMIN_UNLOCK)?.value, 'admin');
    if (!unlock || unlock.c !== u.id || (unlock.v ?? 0) !== (u.sv ?? 0)) return { ...u, roles, adminLocked: true };
  }
  roles = [...roles, 'admin'];
  return { ...u, roles };
}

export function sessionCookie(userId: string, sv = 0) {
  const e = Math.floor(Date.now() / 1000) + 90 * 86400;
  return { name: SESSION, value: sign({ c: userId, e, t: 'session', v: sv }), options: { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/', expires: new Date(e * 1000) } };
}
export function adminUnlockCookie(u: User) {
  const e = Math.floor(Date.now() / 1000) + ADMIN_UNLOCK_HOURS * 3600;
  return { name: ADMIN_UNLOCK, value: sign({ c: u.id, e, t: 'admin', v: u.sv ?? 0 }), options: { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/', expires: new Date(e * 1000) } };
}
export const loginToken = (email: string) => sign({ c: normEmail(email), e: Math.floor(Date.now() / 1000) + 30 * 60, t: 'login' });
/** The window a member sees in full: half-yearly = the 6 months paid for ("2026-12-08..2027-06-07"),
 *  quarterly (older) = its quarter ("2026-Q4"); null for yearly members and everyone else. */
export const userQuarter = (u: User | null) => (!u || !u.periodStart ? null
  : u.plan === 'halfyearly' ? periodWindow(u.periodStart, u.paidUntil)
  : u.plan === 'quarterly' ? quarterOf(u.periodStart) : null);
export const isMember = (u: User | null) => Boolean(u && u.customer && u.paidUntil + 3 * 86400 > Date.now() / 1000);
/** What a member's account shows of the guide (see Pass in lib/data). */
export const userPass = (u: User | null): boolean | { from: string; to: string } => {
  if (!isMember(u)) return false;
  const q = userQuarter(u); return q ? quarterRange(q) : true;
};
