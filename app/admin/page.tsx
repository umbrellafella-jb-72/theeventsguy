import { EmailsAdmin } from '@/components/admin/EmailsAdmin';
import { ADMIN_UNLOCK_HOURS, isAdminEmail } from '@/lib/users';
import { adminLog } from '@/lib/adminlog';
import { webStats } from '@/lib/web-analytics';
import { endSessionsFor } from './security-actions';
import { ReportPage, ReportingGrid } from '@/components/admin/Reporting';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pageUser } from '@/lib/guard';
import { can, roleLabel, type Role } from '@/lib/permissions';
import { allUsers, isMember } from '@/lib/users';
import { allEnquiries, allOpps, allReports, allSpeakers, allSponsors, type Status } from '@/lib/portal';
import { events } from '@/lib/data';
import { addSpeakerFromLinkedIn, closeReport, deleteSpeakers, manageUser, moderate, saveLead, toggleSheetSpeaker } from '../portal/actions';
import { hiddenSheetSpeakers } from '@/lib/portal';
import { SpeakerAvatar } from '@/components/SpeakerAvatar';
import { speakers as sheetSpeakers } from '@/lib/data';
import { allLeads, FORM_LABELS, LEAD_STATUSES, type LeadForm } from '@/lib/leads';
import { members } from '@/lib/store';
import { StatusBadge } from '@/components/portal/Bits';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin — The Events Guy', robots: { index: false } };

const TABS = [['leads', 'Leads'], ['queue', 'Approvals'], ['speakers', 'Speakers'], ['content', 'All content'], ['users', 'Users'], ['reports', 'Reports'], ['emails', 'Emails & forms'], ['reporting', 'Reporting'], ['security', 'Security']] as const;
type Item = { type: 'speaker' | 'sponsor' | 'opportunity'; id: string; title: string; sub: string; status: Status; updatedAt: string; edit: string; view: string | null };

function Actions({ it, tab }: { it: Item; tab: string }) {
  const btn = (action: string, label: string, cls = 'btn-secondary') => (
    <form action={moderate}><input type="hidden" name="type" value={it.type} /><input type="hidden" name="id" value={it.id} /><input type="hidden" name="action" value={action} /><input type="hidden" name="tab" value={tab} />
      <button className={`btn btn-sm ${cls}`} type="submit">{label}</button></form>
  );
  return (
    <div className="prow-actions">
      {it.status !== 'published' && btn('approve', 'Approve', 'btn-primary')}
      <Link className="btn btn-secondary btn-sm" href={it.edit}>Edit</Link>
      {it.status !== 'hidden' && btn('hide', 'Hide')}
      <details className="confirm"><summary className="btn btn-ghost btn-sm">Remove</summary>{btn('remove', 'Remove for good', 'btn-ghost danger')}</details>
    </div>
  );
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ saved?: string; test?: string; key?: string; reset?: string; li?: string; tab?: string; q?: string; done?: string; status?: string; form?: string; lead?: string; metric?: string; deleted?: string }> }) {
  const sp = await searchParams;
  const { me } = await pageUser('/admin');
  if (me.adminLocked) redirect(`/admin/unlock?next=${encodeURIComponent('/admin' + (sp.tab ? `?tab=${sp.tab}` : ''))}`);
  if (!can(me, 'reporting.view')) redirect('/account');
  const tab = TABS.some(t => t[0] === sp.tab) ? sp.tab! : 'leads';
  const log = tab === 'security' ? await adminLog(100) : [];
  const web = tab === 'reporting' ? await webStats(30) : undefined;
  const adminCount = (process.env.ADMIN_EMAILS || '').split(',').filter(x => x.trim()).length;
  const [speakers, sponsors, opps, users, reports, enquiries, leads, subscriberIds] = await Promise.all([allSpeakers(), allSponsors(), allOpps(), allUsers(), allReports(), allEnquiries(), allLeads(), members('subscribers')]);
  const hiddenSheet = await hiddenSheetSpeakers();
  const newLeads = leads.filter(l => l.status === 'new');
  const leadForm = (Object.keys(FORM_LABELS) as LeadForm[]).includes(sp.form as LeadForm) ? sp.form as LeadForm : null;
  const leadStatus = LEAD_STATUSES.some(s => s.key === sp.status) ? sp.status! : null;
  const shownLeads = leads.filter(l => (!leadForm || l.form === leadForm) && (!leadStatus || l.status === leadStatus));
  const leadFilters = new URLSearchParams({ ...(leadForm ? { form: leadForm } : {}), ...(leadStatus ? { status: leadStatus } : {}) }).toString();
  const emailOf = new Map(users.map(u => [u.id, u.email]));
  const items: Item[] = [
    ...speakers.map(p => ({ type: 'speaker' as const, id: p.userId, title: p.name, sub: `Speaker · ${p.managed ? 'added from LinkedIn' : emailOf.get(p.userId) ?? ''}`, status: p.status, updatedAt: p.updatedAt, edit: `/portal/speaker?as=${p.userId}`, view: p.status === 'published' ? `/speakers#sp-${p.userId}` : null })),
    ...sponsors.map(p => ({ type: 'sponsor' as const, id: p.userId, title: p.company, sub: `Sponsor · ${emailOf.get(p.userId) ?? ''}`, status: p.status, updatedAt: p.updatedAt, edit: `/portal/sponsor?as=${p.userId}`, view: null })),
    ...opps.map(o => ({ type: 'opportunity' as const, id: o.id, title: o.title, sub: `Opportunity · ${o.eventName ?? 'no event'} · ${emailOf.get(o.ownerId) ?? ''}`, status: o.status, updatedAt: o.updatedAt, edit: `/portal/opportunities?edit=${o.id}`, view: `/opportunities/${o.id}` })),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const pending = items.filter(i => i.status === 'pending');
  const openReports = reports.filter(r => r.status === 'open');
  const since = new Date(Date.now() - 30 * 86400e3).toISOString();

  return (
    <div className="wrap section portal admin">
      <h1 className="page-title">Admin</h1>
      <nav className="admin-tabs" aria-label="Admin">{TABS.map(([k, l]) => (
        <Link key={k} href={`/admin?tab=${k}`} aria-current={tab === k ? 'page' : undefined}>{l}{k === 'leads' && newLeads.length ? <span className="n">{newLeads.length}</span> : null}{k === 'queue' && pending.length ? <span className="n">{pending.length}</span> : null}{k === 'reports' && openReports.length ? <span className="n">{openReports.length}</span> : null}</Link>
      ))}</nav>
      {sp.done && <p className="note banner" role="status">{({ hide: 'Hidden from the site. Nothing was deleted; show it again any time.', approve: 'Now shown on the site.', remove: 'Removed for good.', suspend: 'Account suspended.', restore: 'Account restored.', roles: 'Roles saved.', sessions: 'Every session for that account has ended. They’ll need a new sign-in code.' } as Record<string, string>)[sp.done] ?? 'Done.'}</p>}

      {tab === 'queue' && (pending.length === 0 ? <p className="muted">Nothing waiting for approval.</p> : (
        <div className="plist">{pending.map(it => (
          <div key={it.type + it.id} className="prow"><div><b>{it.title}</b><span className="muted"> · {it.sub}</span></div><Actions it={it} tab="queue" /></div>
        ))}</div>
      ))}

      {tab === 'emails' && <EmailsAdmin sp={sp as Record<string, string | undefined>} adminEmail={me.email} />}

      {tab === 'speakers' && (
        <>
          <section className="acc-card admin-add">
            <h2>Add a speaker from LinkedIn</h2>
            <p className="muted">Paste their LinkedIn profile link. We fill in what LinkedIn shares publicly (name, headline, company, photo) and open the profile for you to check, complete and publish. LinkedIn often limits these lookups, so some profiles will need filling in by hand.</p>
            {sp.li === 'bad' && <p className="note banner" role="status">That isn’t a LinkedIn profile link. It should look like linkedin.com/in/their-name.</p>}
            {sp.li === 'busy' && <p className="note banner" role="status">Too many LinkedIn lookups in the last hour. Try again later.</p>}
            <form action={addSpeakerFromLinkedIn} className="pform admin-add-form">
              <label>LinkedIn profile link<input name="linkedin" type="text" inputMode="url" autoComplete="off" required placeholder="linkedin.com/in/their-name" /></label>
              <button className="btn btn-primary" type="submit">Add speaker</button>
            </form>
            <p className="hint">Only show a speaker’s photo once they’ve agreed to it. There’s a box for that on their profile.</p>
          </section>
          {sp.deleted === 'confirm' && <p className="note banner" role="status">Nothing was deleted. Tick “I understand this can’t be undone” first.</p>}
          {sp.deleted && sp.deleted !== 'confirm' && <p className="note banner" role="status">Deleted {sp.deleted} speaker profile{sp.deleted === '1' ? '' : 's'}.</p>}
          {(() => {
            const london = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
            const today = london(new Date().toISOString());
            const added = speakers.filter(p => london(p.createdAt) === today);
            if (!added.length) return null;
            return (
              <section className="acc-card" id="added-today" aria-labelledby="added-today-h">
                <h2 id="added-today-h">Added today ({added.length})</h2>
                <p className="muted">Untick any you want to keep. Deleting removes the profile and its photo for good; for speakers added from LinkedIn it also removes their placeholder account. Speakers who signed up themselves keep their account.</p>
                <form action={deleteSpeakers} className="pform">
                  <fieldset><legend className="sr-only">Speakers to delete</legend>
                    {added.map(p => (
                      <label key={p.userId} className="check"><input type="checkbox" name="id" value={p.userId} defaultChecked /> {p.name} <span className="muted">· {[p.headline, p.company].filter(Boolean).join(', ') || 'no headline'} · {p.managed ? 'added from LinkedIn' : 'their own profile'} · {new Date(p.createdAt).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' })}</span></label>
                    ))}
                  </fieldset>
                  <label className="check"><input type="checkbox" name="confirm" value="yes" required /> I understand this can’t be undone</label>
                  <button className="btn btn-primary" type="submit">Delete selected speakers</button>
                </form>
              </section>
            );
          })()}
          <h2 className="admin-sub">Speaker profiles ({speakers.length})</h2>
          <div className="plist">{[...speakers].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(p => (
            <div key={p.userId} className="prow sp-admin-row">
              <SpeakerAvatar id={p.userId} name={p.name} image={p.image ?? null} size={44} />
              <div><b>{p.status === 'published' ? <Link href={`/speakers#sp-${p.userId}`}>{p.name}</Link> : p.name}</b><span className="muted"> · {[p.headline, p.company].filter(Boolean).join(', ') || 'No headline yet'} · {p.managed ? 'added from LinkedIn' : 'self-published'}{p.image ? '' : ' · no photo'}</span> <StatusBadge status={p.status} /></div>
              <div className="prow-actions">
                <Link className="btn btn-secondary btn-sm" href={`/portal/speaker?as=${p.userId}`}>Edit</Link>
                <form action={moderate}><input type="hidden" name="type" value="speaker" /><input type="hidden" name="id" value={p.userId} /><input type="hidden" name="tab" value="speakers" />
                  <input type="hidden" name="action" value={p.status === 'published' ? 'hide' : 'approve'} />
                  <button className={`btn btn-sm ${p.status === 'published' ? 'btn-ghost' : 'btn-primary'}`} type="submit">{p.status === 'published' ? 'Hide from site' : 'Show on site'}</button></form>
              </div>
            </div>
          ))}</div>
          {speakers.length === 0 && <p className="muted">No speaker profiles yet.</p>}
          <h2 className="admin-sub" id="sheet-speakers" style={{ marginTop: 24 }}>From the Google Sheet ({sheetSpeakers.length})</h2>
          <p className="muted">Edit these in the Speakers tab of the sheet. You can hide one here straight away; it stays hidden after each refresh until you show it again.</p>
          <div className="plist">{sheetSpeakers.map(s => { const off = hiddenSheet.has(s.id); return (
            <div key={s.id} className="prow sp-admin-row">
              <SpeakerAvatar id={s.id} name={s.name} image={s.image ?? null} size={44} />
              <div><b>{s.name}</b><span className="muted"> · {[s.role, s.company].filter(Boolean).join(', ') || 'No headline'}</span> <span className={`badge ${off ? '' : 'badge-glen'}`}>{off ? 'Hidden' : 'Shown'}</span></div>
              <div className="prow-actions"><form action={toggleSheetSpeaker}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="action" value={off ? 'show' : 'hide'} />
                <button className={`btn btn-sm ${off ? 'btn-primary' : 'btn-ghost'}`} type="submit">{off ? 'Show on site' : 'Hide from site'}</button></form></div>
            </div>); })}</div>
        </>
      )}

      {tab === 'content' && (
        <>
          <p className="admin-filter">{(['all', 'pending', 'published', 'hidden'] as const).map(s => <Link key={s} href={`/admin?tab=content&status=${s}`} aria-current={(sp.status ?? 'all') === s ? 'page' : undefined}>{s}</Link>)}</p>
          <div className="plist">{items.filter(i => !sp.status || sp.status === 'all' || i.status === sp.status).map(it => (
            <div key={it.type + it.id} className="prow"><div><b>{it.view ? <Link href={it.view}>{it.title}</Link> : it.title}</b><span className="muted"> · {it.sub}</span> <StatusBadge status={it.status} /></div><Actions it={it} tab="content" /></div>
          ))}</div>
          {items.length === 0 && <p className="muted">No profiles or opportunities yet.</p>}
        </>
      )}

      {tab === 'users' && (
        <>
          <form className="dir-search" method="get"><input type="hidden" name="tab" value="users" /><input name="q" type="search" placeholder="Email or name" defaultValue={sp.q ?? ''} /><button className="btn btn-secondary btn-sm" type="submit">Search</button></form>
          <div className="plist">{users.filter(u => !sp.q || `${u.email} ${u.name ?? ''}`.toLowerCase().includes(sp.q.toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100).map(u => (
            <div key={u.id} className="prow user-row">
              <div><b>{u.email}</b><span className="muted"> · {u.name ?? 'no name'} · joined {u.createdAt.slice(0, 10)}{isMember(u) ? ' · member' : ''}</span>{u.status === 'suspended' && <span className="badge badge-rowan">Suspended</span>}</div>
              <form action={manageUser} className="role-form">
                <input type="hidden" name="id" value={u.id} /><input type="hidden" name="action" value="roles" /><input type="hidden" name="q" value={sp.q ?? ''} />
                {(['organiser', 'sponsor', 'speaker'] as Role[]).map(r => <label key={r} className="check"><input type="checkbox" name={`role_${r}`} defaultChecked={u.roles.includes(r)} /> {roleLabel(r)}</label>)}
                {isAdminEmail(u.email) && <span className="muted small">Admin (set by ADMIN_EMAILS in Vercel)</span>}
                <button className="btn btn-secondary btn-sm" type="submit">Save roles</button>
              </form>
              <form action={endSessionsFor}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="q" value={sp.q ?? ''} /><button className="btn btn-ghost btn-sm" type="submit">End all sessions</button></form>
              {u.id !== me.id && <form action={manageUser}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="q" value={sp.q ?? ''} /><input type="hidden" name="action" value={u.status === 'suspended' ? 'restore' : 'suspend'} /><button className="btn btn-ghost btn-sm" type="submit">{u.status === 'suspended' ? 'Restore' : 'Suspend'}</button></form>}
            </div>
          ))}</div>
        </>
      )}

      {tab === 'reports' && (openReports.length === 0 ? <p className="muted">No open reports.</p> : (
        <div className="plist">{openReports.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(r => {
          const it = items.find(i => i.type === r.target.type && i.id === r.target.id);
          return (
            <div key={r.id} className="prow">
              <div><b>{r.target.label}</b><span className="muted"> · {r.target.type} · {r.createdAt.slice(0, 10)} · by {r.by ? emailOf.get(r.by) ?? 'a user' : 'a visitor'}</span><p>“{r.reason}”</p></div>
              <div className="prow-actions">{it ? <Actions it={it} tab="reports" /> : <span className="muted">Already removed</span>}
                <form action={closeReport}><input type="hidden" name="id" value={r.id} /><button className="btn btn-ghost btn-sm" type="submit">Mark resolved</button></form></div>
            </div>
          );
        })}</div>
      ))}

      {tab === 'leads' && (
        <div className="leads">
          <div className="leads-bar">
            <p className="admin-filter">{[['', 'All forms'], ...Object.entries(FORM_LABELS)].map(([k, l]) => <Link key={k} href={`/admin?tab=leads&${new URLSearchParams({ ...(k ? { form: k } : {}), ...(leadStatus ? { status: leadStatus } : {}) })}`} aria-current={(leadForm ?? '') === k ? 'page' : undefined}>{l}</Link>)}</p>
            <p className="admin-filter">{[{ key: '', label: 'Any status' }, ...LEAD_STATUSES].map(s => <Link key={s.key} href={`/admin?tab=leads&${new URLSearchParams({ ...(leadForm ? { form: leadForm } : {}), ...(s.key ? { status: s.key } : {}) })}`} aria-current={(leadStatus ?? '') === s.key ? 'page' : undefined}>{s.label} <span className="muted">{leads.filter(l => (!leadForm || l.form === leadForm) && (!s.key || l.status === s.key)).length}</span></Link>)}</p>
            <div className="leads-export">
              <a className="btn btn-secondary btn-sm" href={`/api/admin/export?what=leads&${leadFilters}`}>Export these leads (CSV)</a>
              <a className="btn btn-ghost btn-sm" href="/api/admin/export?what=subscribers">Export roundup subscribers (CSV)</a>
            </div>
          </div>
          {shownLeads.length === 0 ? <p className="muted">No leads here yet. Every Services, Sponsors and Awards finder enquiry lands in this list.</p> : shownLeads.map(l => (
            <details key={l.id} id={l.id} className={`lead lead-${l.status}`} open={sp.lead === l.id}>
              <summary>
                <span className={`badge ${l.status === 'new' ? 'badge-heather' : l.status === 'won' ? 'badge-glen' : l.status === 'lost' ? 'badge-rowan' : 'badge-torc'}`}>{LEAD_STATUSES.find(s => s.key === l.status)?.label}</span>
                <b>{l.name}</b><span className="muted">{l.company ? ` · ${l.company}` : ''} · {FORM_LABELS[l.form]}{l.interest ? ` · ${l.interest}` : ''}</span>
                <span className="muted lead-when">{new Date(l.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              </summary>
              <div className="lead-body">
                <p><a href={`mailto:${l.email}?subject=${encodeURIComponent(`Re: your ${FORM_LABELS[l.form]} enquiry`)}`}>{l.email}</a>{l.marketing ? <span className="badge badge-glen" style={{ marginLeft: 8 }}>Roundup opt-in</span> : null}{!l.emailed ? <span className="muted"> · alert email didn’t send</span> : null}</p>
                {l.message && <p className="lead-msg">{l.message}</p>}
                {Object.entries(l.details).map(([k, v]) => <p key={k} className="lead-msg"><b>{k === 'quiz' ? 'Quiz answers' : k === 'shortlist' ? 'Their shortlist' : k}:</b>{'\n'}{v}</p>)}
                {l.page && <p className="muted">Sent from <a href={l.page}>{l.page}</a></p>}
                <form action={saveLead} className="lead-form">
                  <input type="hidden" name="id" value={l.id} /><input type="hidden" name="filters" value={leadFilters} />
                  <label>Status<select name="status" defaultValue={l.status}>{LEAD_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
                  <label>Notes<textarea name="notes" rows={3} defaultValue={l.notes} placeholder="Calls, quotes, next steps…" /></label>
                  <button className="btn btn-primary btn-sm" type="submit">Save</button>
                </form>
              </div>
            </details>
          ))}
          <p className="muted" style={{ marginTop: 16 }}>{subscriberIds.length} {subscriberIds.length === 1 ? 'person has' : 'people have'} a roundup record; the export lists those currently opted in.</p>
        </div>
      )}

      {tab === 'security' && (
        <div className="report-page">
          <section className="acc-card">
            <h2>How Admin is protected</h2>
            <ul>
              <li>Admins are exactly the addresses in <code>ADMIN_EMAILS</code> in Vercel ({adminCount} now). Admin can’t be granted from this page; removing an address there removes its access at once.</li>
              <li>Opening Admin needs a fresh emailed code every {ADMIN_UNLOCK_HOURS} hours, even when signed in. Each one sends an “Admin sign-in” alert to the team inbox and Slack.</li>
              <li>Anyone can end all their sessions from their account page; you can do it for any account in Users.</li>
              <li>Admins: keep two-step sign-in switched on for your email account, because the codes go there.</li>
            </ul>
          </section>
          <section className="acc-card">
            <h2>Admin activity</h2>
            {log.length === 0 ? <p className="muted">Nothing logged yet.</p> : (
              <table className="report-table admin-log"><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">What</th><th scope="col">Detail</th></tr></thead>
                <tbody>{log.map((e, i) => <tr key={i}><td>{new Date(e.at).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' })}</td><td>{e.who}</td><td>{e.action}</td><td>{e.detail ?? ''}</td></tr>)}</tbody></table>
            )}
            <p className="muted small">The last 100 of up to 500 kept. People are shown by name or a masked email.</p>
          </section>
        </div>
      )}
      {tab === 'reporting' && (() => {
        const d = { web, users, speakers, sponsors, opps, enquiries, leads, reports, events, pendingCount: pending.length, pending: pending.map(p => ({ title: p.title, sub: p.sub, updatedAt: p.updatedAt })) };
        return sp.metric ? <ReportPage d={d} slug={sp.metric} /> : <ReportingGrid d={d} />;
      })()}
    </div>
  );
}
