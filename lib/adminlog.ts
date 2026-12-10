// Admin activity log: who did what in Admin, newest first (last 500 kept).
// People are shown by name, or a masked email, never a full address.
import { redis } from './store';
import type { User } from './users';

export type AdminLogEntry = { at: string; who: string; action: string; detail?: string };
const KEY = 'admin-log';

export function maskEmail(email: string): string {
  const [local, domain = ''] = email.split('@');
  const parts = domain.split('.');
  const host = parts.slice(0, -1).join('.') || domain, tld = parts.length > 1 ? parts[parts.length - 1] : '';
  const m = (x: string) => x ? `${x[0]}•••` : '';
  return `${m(local)}@${m(host)}${tld ? '.' + (parts.length > 2 ? parts.slice(-2).join('.') : tld) : ''}`;
}
export const whoIs = (u: Pick<User, 'name' | 'email'>) => u.name?.trim() || maskEmail(u.email);

export async function logAdmin(u: Pick<User, 'name' | 'email'>, action: string, detail?: string): Promise<void> {
  try {
    await redis('LPUSH', KEY, JSON.stringify({ at: new Date().toISOString(), who: whoIs(u), action, detail: detail?.slice(0, 300) } satisfies AdminLogEntry));
    await redis('LTRIM', KEY, 0, 499);
  } catch { /* logging must never block an admin action */ }
}
export async function adminLog(limit = 100): Promise<AdminLogEntry[]> {
  try { return (await redis<string[]>('LRANGE', KEY, 0, limit - 1)).map(x => JSON.parse(x)); } catch { return []; }
}
