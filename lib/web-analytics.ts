// Reads visit numbers from Vercel Web Analytics for Admin → Reporting (read-only).
// Needs, in Vercel: VERCEL_ANALYTICS_TOKEN (an access token, scoped to the team, with an expiry),
// VERCEL_ANALYTICS_PROJECT_ID (the project's prj_… id) and, for a team project, VERCEL_ANALYTICS_TEAM_ID.
// The token is only ever used here, on the server; it's never shown in Admin.
// API: https://vercel.com/docs/analytics/web-analytics-api

export type Row = { key: string; pageviews: number; visitors: number };
export type WebStats = {
  ok: true; days: number; since: string; until: string;
  pageviews: number; visitors: number; visitorsExact: boolean;
  daily: { day: string; pageviews: number; visitors: number }[];
  pages: Row[]; referrers: Row[]; countries: Row[]; devices: Row[];
} | { ok: false; reason: 'not-connected' | 'error'; message?: string };

const API = process.env.VERCEL_ANALYTICS_API_BASE || 'https://api.vercel.com'; // override for tests only
export const webAnalyticsReady = () => Boolean(process.env.VERCEL_ANALYTICS_TOKEN && (process.env.VERCEL_ANALYTICS_PROJECT_ID || process.env.VERCEL_PROJECT_ID));

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const num = (x: unknown) => (typeof x === 'number' && isFinite(x) ? x : 0);

async function query(path: string, params: Record<string, string>): Promise<unknown> {
  const q = new URLSearchParams({ projectId: (process.env.VERCEL_ANALYTICS_PROJECT_ID || process.env.VERCEL_PROJECT_ID)!, ...params });
  const team = process.env.VERCEL_ANALYTICS_TEAM_ID;
  if (team) q.set(team.startsWith('team_') ? 'teamId' : 'slug', team);
  const res = await fetch(`${API}/v1/query/web-analytics/${path}?${q}`, {
    headers: { Authorization: `Bearer ${process.env.VERCEL_ANALYTICS_TOKEN}` },
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 600 }, // Vercel's numbers are cached for 10 minutes
  });
  if (!res.ok) throw new Error(`Vercel said ${res.status}${res.status === 401 || res.status === 403 ? ' (check the token and its team scope)' : ''}`);
  return ((await res.json()) as { data?: unknown }).data;
}
const rows = (data: unknown, dim: string): Row[] =>
  (Array.isArray(data) ? data : []).map((r: Record<string, unknown>) => ({ key: String(r[dim] ?? r.key ?? '(none)') || '(none)', pageviews: num(r.pageviews), visitors: num(r.visitors) }));

/** The last `days` days (to today, UTC), with top pages, referrers, countries and devices. */
export async function webStats(days = 30): Promise<WebStats> {
  if (!webAnalyticsReady()) return { ok: false, reason: 'not-connected' };
  const until = new Date(), since = new Date(Date.now() - (days - 1) * 86400e3);
  const base = { since: ymd(since), until: ymd(until) };
  try {
    const [daily, pages, referrers, countries, devices, total] = await Promise.all([
      query('visits/aggregate', { ...base, by: 'day' }),
      query('visits/aggregate', { ...base, by: 'requestPath', limit: '15' }),
      query('visits/aggregate', { ...base, by: 'referrerHostname', limit: '10' }),
      query('visits/aggregate', { ...base, by: 'country', limit: '10' }),
      query('visits/aggregate', { ...base, by: 'deviceType', limit: '5' }),
      query('visits/aggregate', base).catch(() => null), // the window's unique visitors, if the API allows no grouping
    ]);
    const days_ = (Array.isArray(daily) ? daily : []).map((r: Record<string, unknown>) => ({ day: String(r.timestamp ?? '').slice(0, 10), pageviews: num(r.pageviews), visitors: num(r.visitors) }));
    const t = Array.isArray(total) ? total[0] : total as Record<string, unknown> | null;
    const exact = !!t && typeof (t as Record<string, unknown>).visitors === 'number';
    return {
      ok: true, days, since: base.since, until: base.until,
      pageviews: days_.reduce((n, d) => n + d.pageviews, 0),
      visitors: exact ? num((t as Record<string, unknown>).visitors) : days_.reduce((n, d) => n + d.visitors, 0),
      visitorsExact: exact,
      daily: days_,
      pages: rows(pages, 'requestPath'), referrers: rows(referrers, 'referrerHostname'),
      countries: rows(countries, 'country'), devices: rows(devices, 'deviceType'),
    };
  } catch (e) {
    console.error('[web-analytics]', e);
    return { ok: false, reason: 'error', message: (e as Error).message };
  }
}
