import Link from 'next/link';
import type { ReactNode } from 'react';
import type { WebStats } from '@/lib/web-analytics';
import type { User } from '@/lib/users';
import { isMember } from '@/lib/users';
import type { Enquiry, Opportunity, Report, SpeakerProfile, SponsorProfile } from '@/lib/portal';
import type { Lead } from '@/lib/leads';
import { FORM_LABELS, LEAD_STATUSES } from '@/lib/leads';
import { generatedAt, type EventItem } from '@/lib/data';

type Row = { title: string; meta: string; href?: string };
type Metric = {
  slug: string; label: string; value: number | null; about: string;
  rows: Row[]; dates?: string[]; breakdown?: [string, number][];
  link?: { href: string; label: string };
  series?: { label: string; n: number }[];              // ready-made bars (e.g. daily visits)
  tables?: { title: string; head: [string, string, string]; rows: [string, number, number][] }[];
  notice?: ReactNode; rowsTitle?: string; cta?: string;
};
export type ReportingData = {
  users: User[]; speakers: SpeakerProfile[]; sponsors: SponsorProfile[]; opps: Opportunity[];
  enquiries: Enquiry[]; leads: Lead[]; reports: Report[]; events: EventItem[]; pendingCount: number;
  pending: { title: string; sub: string; updatedAt: string }[];
  web?: WebStats;
};

const day = (iso: string) => iso.slice(0, 10);
const count = <T,>(xs: T[], key: (x: T) => string) => {
  const m = new Map<string, number>(); for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const byNewest = <T extends { createdAt: string }>(xs: T[]) => [...xs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const planName = (u: User) => u.plan === 'yearly' ? 'Yearly' : u.plan === 'quarterly' ? 'Quarterly' : 'Half-yearly';
const userRow = (u: User, extra = ''): Row => ({ title: u.email, meta: `${u.name ?? 'no name'} · joined ${day(u.createdAt)}${extra}`, href: `/admin?tab=users&q=${encodeURIComponent(u.email)}` });

export function metrics(d: ReportingData): Metric[] {
  const since = new Date(Date.now() - 30 * 86400e3).toISOString();
  const { users, speakers, sponsors, opps, enquiries, leads, reports, events } = d;
  const members = users.filter(isMember);
  const withRole = (r: string) => users.filter(u => u.roles.includes(r as User['roles'][number]));
  const recentEnq = enquiries.filter(e => e.createdAt > since);
  const replies = enquiries.flatMap(e => e.messages.slice(1).filter(m => m.at > since).map(m => ({ e, at: m.at })));
  const leadRow = (l: Lead): Row => ({ title: `${l.name} · ${l.company ?? l.email}`, meta: `${FORM_LABELS[l.form]} · ${LEAD_STATUSES.find(s => s.key === l.status)?.label} · ${day(l.createdAt)}`, href: `/admin?tab=leads&lead=${l.id}#${l.id}` });
  const enqRow = (e: Enquiry): Row => ({ title: e.subject || e.about.label, meta: `About ${e.about.type} “${e.about.label}” · ${e.messages.length} message${e.messages.length === 1 ? '' : 's'} · ${e.status} · ${day(e.createdAt)}` });
  const roleMetric = (slug: string, label: string, role: string, about: string): Metric => {
    const xs = withRole(role);
    return { slug, label, value: xs.length, about, rows: byNewest(xs).map(u => userRow(u)), dates: xs.map(u => u.createdAt), link: { href: '/admin?tab=users', label: 'Manage users' } };
  };
  const live = <T extends { status: string; createdAt: string; updatedAt: string }>(xs: T[]) => xs.filter(x => x.status === 'published');
  const savedCounts = count(users.flatMap(u => u.saved), id => id);
  const nameOf = new Map(events.map(e => [e.id, e]));

  return [
    ...webMetrics(d.web),
    { slug: 'accounts', label: 'Accounts', value: users.length, about: 'Every account on the site, free and paid, including suspended ones.',
      rows: byNewest(users).map(u => userRow(u, isMember(u) ? ` · ${planName(u)} member` : u.status === 'suspended' ? ' · suspended' : '')),
      dates: users.map(u => u.createdAt), breakdown: [['Members', members.length], ['Free', users.length - members.length], ['Suspended', users.filter(u => u.status === 'suspended').length], ['Signed in during the last 30 days', users.filter(u => (u.lastLogin ?? '') > since).length]],
      link: { href: '/admin?tab=users', label: 'Manage users' } },
    { slug: 'new-accounts', label: 'New in 30 days', value: users.filter(u => u.createdAt > since).length, about: 'Accounts created in the last 30 days.',
      rows: byNewest(users.filter(u => u.createdAt > since)).map(u => userRow(u, isMember(u) ? ' · member' : '')), dates: users.map(u => u.createdAt),
      breakdown: [['Became members', users.filter(u => u.createdAt > since && isMember(u)).length], ['Still free', users.filter(u => u.createdAt > since && !isMember(u)).length]] },
    { slug: 'members', label: 'Members', value: members.length, about: 'Accounts with a paid membership running today. Renewal dates come from Stripe.',
      rows: [...members].sort((a, b) => a.paidUntil - b.paidUntil).map(u => ({ ...userRow(u), meta: `${planName(u)} · renews or ends ${new Date(u.paidUntil * 1000).toISOString().slice(0, 10)} · joined ${day(u.createdAt)}` })),
      dates: members.map(u => u.periodStart ? new Date(u.periodStart * 1000).toISOString() : u.createdAt), breakdown: count(members, planName),
      link: { href: '/admin?tab=emails#payments', label: 'Payments checks' } },
    roleMetric('organisers', 'Organisers', 'organiser', 'Accounts with the organiser role (can post opportunities).'),
    roleMetric('sponsors', 'Sponsors', 'sponsor', 'Accounts with the sponsor role.'),
    roleMetric('speakers', 'Speakers', 'speaker', 'Accounts with the speaker role.'),
    { slug: 'speaker-profiles', label: 'Speaker profiles live', value: live(speakers).length, about: 'Speaker profiles shown on the Speakers page.',
      rows: [...live(speakers)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(p => ({ title: p.name, meta: `${p.headline ?? ''}${p.company ? ` · ${p.company}` : ''} · updated ${day(p.updatedAt)}`, href: `/speakers#sp-${p.userId}` })),
      dates: live(speakers).map(p => p.createdAt), breakdown: count(speakers, p => ({ published: 'Live', pending: 'Waiting for approval', hidden: 'Hidden', draft: 'Draft' } as Record<string, string>)[p.status] ?? p.status),
      link: { href: '/admin?tab=speakers', label: 'Manage speakers' } },
    { slug: 'sponsor-profiles', label: 'Sponsor profiles live', value: live(sponsors).length, about: 'Sponsor profiles visible to organisers.',
      rows: [...live(sponsors)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(p => ({ title: p.company, meta: `${p.sectors.join(', ') || 'no sectors'} · updated ${day(p.updatedAt)}`, href: `/portal/sponsor?as=${p.userId}` })),
      dates: live(sponsors).map(p => p.createdAt), breakdown: count(sponsors, p => p.status), link: { href: '/admin?tab=content', label: 'All content' } },
    { slug: 'opportunities', label: 'Opportunities live', value: live(opps).length, about: 'Sponsorship and speaking opportunities currently shown on the site.',
      rows: [...live(opps)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(o => ({ title: o.title, meta: `${o.eventName ?? 'no event'}${o.city ? ` · ${o.city}` : ''}${o.when ? ` · ${o.when}` : ''}`, href: `/opportunities/${o.id}` })),
      dates: live(opps).map(o => o.createdAt), breakdown: count(opps, o => o.status), link: { href: '/admin?tab=content', label: 'All content' } },
    { slug: 'waiting', label: 'Waiting for approval', value: d.pendingCount, about: 'Profiles and opportunities saved by users that need an admin to approve them before they go live.',
      rows: d.pending.map(p => ({ title: p.title, meta: `${p.sub} · saved ${day(p.updatedAt)}`, href: '/admin?tab=queue' })), dates: d.pending.map(p => p.updatedAt),
      link: { href: '/admin?tab=queue', label: 'Open approvals' } },
    { slug: 'enquiries', label: 'Enquiries (30 days)', value: recentEnq.length, about: 'New conversations started through the site’s “Get in touch” buttons on speakers, sponsors and opportunities in the last 30 days.',
      rows: byNewest(recentEnq).map(enqRow), dates: enquiries.map(e => e.createdAt), breakdown: count(recentEnq, e => `About a ${e.about.type}`) },
    { slug: 'replies', label: 'Replies (30 days)', value: replies.length, about: 'Messages sent back and forth in existing conversations in the last 30 days (the first message of each conversation is not counted).',
      rows: [...replies].sort((a, b) => b.at.localeCompare(a.at)).map(r => ({ ...enqRow(r.e), meta: `Reply on ${day(r.at)} · ${enqRow(r.e).meta}` })), dates: replies.map(r => r.at) },
    { slug: 'new-leads', label: 'New leads', value: leads.filter(l => l.status === 'new').length, about: 'Form submissions you haven’t marked as contacted, won or lost yet.',
      rows: byNewest(leads.filter(l => l.status === 'new')).map(leadRow), dates: leads.filter(l => l.status === 'new').map(l => l.createdAt),
      breakdown: count(leads.filter(l => l.status === 'new'), l => FORM_LABELS[l.form]), link: { href: '/admin?tab=leads&status=new', label: 'Open new leads' } },
    { slug: 'leads-30', label: 'Leads (30 days)', value: leads.filter(l => l.createdAt > since).length, about: 'Every form submission in the last 30 days, whatever its status.',
      rows: byNewest(leads.filter(l => l.createdAt > since)).map(leadRow), dates: leads.map(l => l.createdAt),
      breakdown: count(leads.filter(l => l.createdAt > since), l => FORM_LABELS[l.form]), link: { href: '/admin?tab=leads', label: 'Open leads' } },
    { slug: 'leads-won', label: 'Leads won', value: leads.filter(l => l.status === 'won').length, about: 'Leads you’ve marked as won.',
      rows: [...leads.filter(l => l.status === 'won')].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(leadRow), dates: leads.filter(l => l.status === 'won').map(l => l.updatedAt),
      breakdown: [...count(leads.filter(l => l.status === 'won'), l => FORM_LABELS[l.form]), ['Win rate of closed leads (%)', Math.round(100 * leads.filter(l => l.status === 'won').length / Math.max(1, leads.filter(l => l.status === 'won' || l.status === 'lost').length))]],
      link: { href: '/admin?tab=leads&status=won', label: 'Open won leads' } },
    { slug: 'open-reports', label: 'Open reports', value: reports.filter(r => r.status === 'open').length, about: 'Content people have reported as wrong or inappropriate that hasn’t been resolved yet.',
      rows: byNewest(reports.filter(r => r.status === 'open')).map(r => ({ title: r.target.label, meta: `${r.target.type} · “${r.reason}” · ${day(r.createdAt)}`, href: '/admin?tab=reports' })),
      dates: reports.map(r => r.createdAt), breakdown: [['Open', reports.filter(r => r.status === 'open').length], ['Resolved', reports.filter(r => r.status === 'resolved').length]],
      link: { href: '/admin?tab=reports', label: 'Open reports' } },
    { slug: 'saved-events', label: 'Saved events', value: users.reduce((n, u) => n + u.saved.length, 0), about: 'Events and awards saved to people’s shortlists, most saved first.',
      rows: savedCounts.map(([id, n]) => { const e = nameOf.get(id); return { title: e?.name ?? id, meta: `Saved by ${n} ${n === 1 ? 'person' : 'people'}${e ? ` · ${e.dates} · ${e.city}` : ' · no longer in the guide'}`, href: e ? `/events/${id}` : undefined }; }),
      breakdown: [['People with a shortlist', users.filter(u => u.saved.length).length], ['Different events saved', savedCounts.length]] },
    { slug: 'events', label: 'Events in the guide', value: events.length, about: `Everything in the guide: events and awards from the master Google Sheet, which is checked for changes every morning. Last refreshed ${new Date(generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' })}.`,
      rows: [...events].sort((a, b) => a.sortKey.localeCompare(b.sortKey)).map(e => ({ title: e.name, meta: `${e.kind === 'award' ? 'Award' : 'Event'} · ${e.dates} · ${e.city || e.area} · ${e.status}`, href: `/events/${e.id}` })),
      breakdown: [['Events', events.filter(e => e.kind === 'event').length], ['Awards', events.filter(e => e.kind === 'award').length], ...count(events, e => e.status).map(([k, n]) => [`Status: ${k}`, n] as [string, number])] },
  ];
}

function webMetrics(web: WebStats | undefined): Metric[] {
  if (!web) return [];
  const short = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  const setup = (
    <div className="note banner">
      {web.ok ? null : web.reason === 'error'
        ? <p>Couldn’t read Vercel Web Analytics just now: {web.message}. The other reports are unaffected.</p>
        : <>
            <p><b>Not connected yet.</b> To show visits here, add three settings in Vercel → Project → Settings → Environment Variables, then redeploy:</p>
            <ol>
              <li><code>VERCEL_ANALYTICS_TOKEN</code>: create one in Vercel → Account Settings → Tokens. Scope it to your team only and give it an expiry date. It’s only used to read visit numbers and is never shown here.</li>
              <li><code>VERCEL_ANALYTICS_PROJECT_ID</code>: the project ID (starts <code>prj_</code>), from Project → Settings → General.</li>
              <li><code>VERCEL_ANALYTICS_TEAM_ID</code>: the team ID (starts <code>team_</code>) or team URL slug, from Team → Settings → General.</li>
            </ol>
          </>}
    </div>
  );
  if (!web.ok) { const cta = web.reason === 'error' ? 'Check →' : 'Set up →'; return [
    { slug: 'visitors', label: 'Visitors (30 days)', value: null, about: 'Visitors to the public site, from Vercel Web Analytics.', rows: [], notice: setup, cta },
    { slug: 'pageviews', label: 'Page views (30 days)', value: null, about: 'Pages viewed on the public site, from Vercel Web Analytics.', rows: [], notice: setup, cta },
  ]; }
  const tbl = (title: string, head: string, r: { key: string; pageviews: number; visitors: number }[]) => ({ title, head: [head, 'Views', 'Visitors'] as [string, string, string], rows: r.map(x => [x.key, x.pageviews, x.visitors] as [string, number, number]) });
  const pageRows = web.pages.map(p => ({ title: p.key, meta: `${p.pageviews} views · ${p.visitors} visitors`, href: p.key.startsWith('/') ? p.key : undefined }));
  const tables = [tbl('Where visitors came from', 'Site', web.referrers.map(r => ({ ...r, key: r.key === '(none)' || !r.key ? 'Direct or unknown' : r.key }))), tbl('Countries', 'Country', web.countries), tbl('Devices', 'Device', web.devices)];
  const about = `From Vercel Web Analytics, ${short(web.since)} to ${short(web.until)}. Cookieless: account, sign-in and Admin pages aren’t counted, and anything after “?” in an address is dropped. Numbers refresh every 10 minutes.`;
  return [
    { slug: 'visitors', label: 'Visitors (30 days)', value: web.visitors, about: about + (web.visitorsExact ? '' : ' The visitor total adds up each day’s visitors, so someone who came on two days counts twice.'),
      rows: pageRows, rowsTitle: 'Top pages', series: web.daily.map(d => ({ label: short(d.day), n: d.visitors })), tables, link: { href: 'https://vercel.com/dashboard', label: 'Open in Vercel' } },
    { slug: 'pageviews', label: 'Page views (30 days)', value: web.pageviews, about,
      rows: pageRows, rowsTitle: 'Top pages', series: web.daily.map(d => ({ label: short(d.day), n: d.pageviews })), tables, link: { href: 'https://vercel.com/dashboard', label: 'Open in Vercel' } },
  ];
}

/** Weekly counts for the last 12 weeks, oldest first. */
function weeks(dates: string[]) {
  const end = Date.now(); const out: { from: string; n: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const a = end - (i + 1) * 7 * 86400e3, b = end - i * 7 * 86400e3;
    out.push({ from: new Date(a + 86400e3).toISOString().slice(5, 10).split('-').reverse().join('/'), n: dates.filter(s => { const t = Date.parse(s); return t > a && t <= b; }).length });
  }
  return out;
}

export function ReportingGrid({ d }: { d: ReportingData }) {
  return (
    <div className="stats-grid">{metrics(d).map(m => (
      <Link key={m.slug} className="stat-card" href={`/admin?tab=reporting&metric=${m.slug}`}><b>{m.value ?? '—'}</b><span>{m.label}</span><i aria-hidden="true">{m.cta ?? 'View report →'}</i></Link>
    ))}</div>
  );
}

export function ReportPage({ d, slug }: { d: ReportingData; slug: string }) {
  const all = metrics(d); const m = all.find(x => x.slug === slug);
  if (!m) return <p className="muted">That report doesn’t exist. <Link href="/admin?tab=reporting">Back to Reporting</Link></p>;
  const i = all.indexOf(m); const prev = all[i - 1], next = all[i + 1];
  const w = m.dates ? weeks(m.dates) : null; const max = w ? Math.max(1, ...w.map(x => x.n)) : 1;
  const SHOW = 200;
  return (
    <div className="report-page">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/admin?tab=reporting">Reporting</Link> / <span aria-current="page">{m.label}</span></nav>
      <header className="report-head">
        <div><h2>{m.label}</h2><p className="muted">{m.about}</p></div>
        <div className="report-num"><b>{m.value ?? '—'}</b>{m.link && <Link className="btn btn-secondary btn-sm" href={m.link.href}>{m.link.label}</Link>}</div>
      </header>

      {m.notice}
      {m.series && m.series.length > 0 && (() => {
        const top = Math.max(1, ...m.series.map(x => x.n)); const every = Math.ceil(m.series.length / 8);
        return (
          <section className="acc-card">
            <h3>Day by day</h3>
            <div className="report-bars report-bars-daily" style={{ gridTemplateColumns: `repeat(${m.series.length}, 1fr)` }} role="img" aria-label={`Daily ${m.label.toLowerCase()}, oldest first: ${m.series.map(x => `${x.label}: ${x.n}`).join('; ')}`}>
              {m.series.map((x, k) => <div key={k} title={`${x.label}: ${x.n}`}><span style={{ height: `${(x.n / top) * 100}%` }} /><small>{k % every === 0 ? x.label : ''}</small></div>)}
            </div>
            <p className="muted small">Busiest day: {[...m.series].sort((a, b) => b.n - a.n)[0].label} ({top}).</p>
          </section>
        );
      })()}
      {m.tables?.map(t => (
        <section className="acc-card" key={t.title}>
          <h3>{t.title}</h3>
          {t.rows.length === 0 ? <p className="muted">Nothing yet.</p> : (
            <table className="report-table report-table-3"><thead><tr><th scope="col">{t.head[0]}</th><th scope="col">{t.head[1]}</th><th scope="col">{t.head[2]}</th></tr></thead>
              <tbody>{t.rows.map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
          )}
        </section>
      ))}
      {w && (
        <section className="acc-card">
          <h3>Last 12 weeks</h3>
          <div className="report-bars" role="img" aria-label={`Weekly counts, oldest first: ${w.map(x => `week from ${x.from}: ${x.n}`).join('; ')}`}>
            {w.map((x, k) => <div key={k} title={`Week from ${x.from}: ${x.n}`}><span style={{ height: `${(x.n / max) * 100}%` }} />{x.n > 0 && <em>{x.n}</em>}<small>{k % 2 === 0 || k === 11 ? x.from : ''}</small></div>)}
          </div>
          <p className="muted small">Each bar is one week, by date {m.slug === 'leads-won' ? 'marked won' : m.slug === 'replies' ? 'sent' : 'created'}. Total in these 12 weeks: {w.reduce((n, x) => n + x.n, 0)}.</p>
        </section>
      )}

      {m.breakdown && m.breakdown.length > 0 && (
        <section className="acc-card">
          <h3>Breakdown</h3>
          <table className="report-table"><tbody>{m.breakdown.map(([k, n]) => <tr key={k}><th scope="row">{k}</th><td>{n}</td></tr>)}</tbody></table>
        </section>
      )}

      {(m.value !== null || m.rows.length > 0) && <section className="acc-card">
        <h3>{m.rowsTitle && m.rows.length ? m.rowsTitle : m.rows.length === 0 ? 'Nothing to list' : `The ${Math.min(m.rows.length, SHOW)} behind this number${m.rows.length > SHOW ? ` (first ${SHOW} of ${m.rows.length})` : ''}`}</h3>
        {m.rows.length === 0 ? <p className="muted">Nothing here yet.</p> : (
          <ol className="report-rows">{m.rows.slice(0, SHOW).map((r, k) => (
            <li key={k}>{r.href ? <Link href={r.href}>{r.title}</Link> : <b>{r.title}</b>}<span className="muted">{r.meta}</span></li>
          ))}</ol>
        )}
      </section>}

      <nav className="report-pager" aria-label="Other reports">
        {prev ? <Link href={`/admin?tab=reporting&metric=${prev.slug}`}>← {prev.label}</Link> : <span />}
        {next ? <Link href={`/admin?tab=reporting&metric=${next.slug}`}>{next.label} →</Link> : <span />}
      </nav>
    </div>
  );
}
