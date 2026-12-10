import { signOutEverywhere } from '@/app/admin/security-actions';
import Link from 'next/link';
import { getSubscriber } from '@/lib/marketing';
import { getAccess, longToken } from '@/lib/access';
import { getUser, roleNeedsMembership, sessionUser } from '@/lib/users';
import { refreshMembership } from '@/lib/membership';
import { storeReady } from '@/lib/store';
import { emailReady } from '@/lib/email';
import { siteUrl } from '@/lib/stripe';
import { ROLES, can, roleLabel } from '@/lib/permissions';
import { getSpeaker, getSponsor, inbox } from '@/lib/portal';
import { deleteSearch, toggleRole } from '../portal/actions';
import { StatusBadge } from '@/components/portal/Bits';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My account — The Events Guy' };

const NEED: Record<string, string> = {
  'opportunity.post': 'Posting sponsorship opportunities needs the Organiser role.',
  enquiry: 'Sending enquiries needs the Organiser or Sponsor role.',
  directory: 'Searching sponsors and speakers needs the Organiser role.',
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ saved?: string; unsubscribed?: string; role?: string; members?: string; need?: string; welcome?: string; demoBilling?: string; already?: string }> }) {
  const sp = await searchParams;
  let u = await sessionUser();
  // Check Stripe each visit for anyone with a membership on record, so this page never shows one
  // Stripe no longer has (a cancelled or test-mode subscription, say).
  if (u && (u.customer || u.paidUntil)) u = await refreshMembership(u);
  const a = await getAccess();
  const stored = u ? await getUser(u.id) : null; // roles as saved, before membership rules apply

  if (!u) {
    // Accounts not switched on yet: members still get billing from here.
    return (
      <div className="wrap section account">
        <h1 className="page-title">My account</h1>
        {sp.unsubscribed && <p className="note banner" role="status">You’re unsubscribed from those emails.</p>}
        {a.paid && !a.open ? <>
          <section className="acc-card">
            <h2>Finish setting up your account</h2>
            <p>Your membership is active on this device, but you’re not signed in yet. Sign in with the email address you paid with: that puts the membership on your account, so it works on any device, with calendar sync and reminders.</p>
            <div className="acc-actions">
              <Link className="btn btn-primary" href="/login?next=/account">Sign in with my email</Link>
              <form action="/api/portal" method="post"><button className="btn btn-secondary" type="submit">Manage billing</button></form>
            </div>
          </section>
          <section className="acc-card">
            <h2>Using a shared computer?</h2>
            <p className="muted">Remove the membership from this browser. It stays on your account: sign in again any time with the email you paid with.</p>
            <form action="/api/logout" method="post"><button className="btn btn-ghost btn-sm" type="submit">Sign out of this device</button></form>
          </section>
        </> : <div className="lock-panel"><h2>Sign in or create a free account</h2><p>One login for your shortlist, saved searches, your speaker, sponsor or organiser profile, and your membership.</p><Link className="btn btn-primary" href="/login">Sign in</Link></div>}
      </div>
    );
  }  const roundup = storeReady() ? await getSubscriber(u.email).catch(() => null) : null;


  const member = a.paid;
  const [spk, spn, msgs] = await Promise.all([getSpeaker(u.id), getSponsor(u.id), inbox(u.id)]);
  const unread = msgs.filter(m => m.unreadBy.includes(u.id)).length;
  const feed = member ? `${siteUrl()}/api/calendar/${longToken(u.id, 'feed')}` : null;
  const renews = a.paidUntil ? new Date(a.paidUntil * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  return (
    <div className="wrap section account">
      <div className="acc-head">
        <div><h1 className="page-title">My account</h1><p className="muted">{u.email} · {u.roles.map(roleLabel).join(', ')}{member ? ' · Member' : ''}</p></div>
        <form action="/api/logout" method="post"><button className="btn btn-ghost btn-sm" type="submit">Sign out</button></form>
      </div>
      {sp.saved && <p className="note banner" role="status">Settings saved.</p>}
      {sp.unsubscribed && <p className="note banner" role="status">You’re unsubscribed from those emails.</p>}
      {sp.demoBilling && <p className="note banner" role="status">Billing is switched off for demo accounts — real members go to Stripe’s billing page from here.</p>}
      {sp.need && <p className="note banner" role="status">{NEED[sp.need] ?? 'That needs another role — switch it on below.'}</p>}
      {sp.role && <p className="note banner" role="status">{u.roles.includes(sp.role as never) ? `${roleLabel(sp.role as never)} role switched on.` : `${roleLabel(sp.role as never)} role switched off.`}</p>}

      <section className="acc-card" id="roles">
        <h2>My roles</h2>
        <p className="muted">One login, as many roles as you need — an organiser who also speaks, say. A speaker profile is free; the organiser and sponsor roles open sponsorship budgets and contacts, so they come with a membership.</p>
        {sp.members && <p className="note banner" role="status">The {roleLabel(sp.members as never).toLowerCase()} role comes with a membership. <Link href="/#pricing">See membership plans</Link>, or if you’re a sponsor, <Link href="/sponsors#sponsor-profile">apply to be listed</Link> and we’ll set it up when we approve you.</p>}
        <div className="role-list">
          {ROLES.filter(r => r.key !== 'visitor').map(r => {
            const on = u.roles.includes(r.key as never);
            return (
              <div key={r.key} className={`role${on ? ' is-on' : ''}`}>
                <div><b>{r.label}</b><p>{r.can}</p></div>
                {r.selfServe && stored && roleNeedsMembership(stored, r.key as never)
                  ? <span className="role-members">{stored.roles.includes(r.key as never) ? 'Paused until you’re a member. ' : ''}<Link className="btn btn-sm btn-secondary" href="/#pricing">Members only</Link></span>
                  : r.selfServe
                  ? <form action={toggleRole}><input type="hidden" name="role" value={r.key} /><button className={`btn btn-sm ${on ? 'btn-secondary' : 'btn-primary'}`} type="submit">{on ? 'Switch off' : 'Switch on'}</button></form>
                  : <span className="badge">{on ? 'Yours' : r.key === 'admin' ? 'By invitation' : ''}</span>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="acc-card">
        <h2>My tools</h2>
        <div className="tool-grid">
          <Link className="tool" href="/shortlist"><b>My events</b><span>{u.saved.length} saved</span></Link>
          <Link className="tool" href="/portal/inbox"><b>Messages</b><span>{unread ? `${unread} unread` : `${msgs.length} conversation${msgs.length === 1 ? '' : 's'}`}</span></Link>
          {can(u, 'speakerProfile.publish') && <Link className="tool" href="/portal/speaker"><b>Speaker profile</b><span>{spk ? <StatusBadge status={spk.status} /> : 'Not started'}</span></Link>}
          {can(u, 'sponsorProfile.publish') && <Link className="tool" href="/portal/sponsor"><b>Sponsor profile</b><span>{spn ? <StatusBadge status={spn.status} /> : 'Not started'}</span></Link>}
          {can(u, 'opportunity.post') && <Link className="tool" href="/portal/opportunities"><b>My sponsorship opportunities</b><span>Post and manage</span></Link>}
          {can(u, 'opportunity.search') && <Link className="tool" href="/opportunities"><b>Find opportunities</b><span>With budgets and contacts</span></Link>}
          {can(u, 'directory.sponsors') && <Link className="tool" href="/portal/directory?type=sponsors"><b>Find sponsors</b><span>Search and enquire</span></Link>}
          {can(u, 'directory.speakers') && <Link className="tool" href="/portal/directory?type=speakers"><b>Find speakers</b><span>Search and enquire</span></Link>}
          {can(u, 'reporting.view') && <Link className="tool is-admin" href="/admin"><b>Admin</b><span>Approvals, users, reports</span></Link>}
        </div>
      </section>

      <section className="acc-card" id="searches">
        <h2>Saved searches</h2>
        {u.searches.length === 0 ? <p className="muted">Set filters in <Link href="/guide">the guide</Link> and choose “Save this search”.</p> : (
          <ul className="saved-searches">{u.searches.map(s => (
            <li key={s.id}><Link href={`/guide?${s.query}`}>{s.name}</Link>
              <form action={deleteSearch}><input type="hidden" name="id" value={s.id} /><button className="btn btn-ghost btn-sm" type="submit">Delete</button></form></li>
          ))}</ul>
        )}
      </section>

      <section className="acc-card" id="billing">
        <h2>Membership & billing</h2>
        {sp.already && <p className="note banner" role="status">You already have a membership, so we didn’t start a second one. To switch between half-yearly and yearly, use Manage billing.</p>}
        {member ? (
          <>
            <p>{a.open ? 'This site is in open mode: everything is unlocked.' : <>Your membership is active{renews ? <> and paid up to <b>{renews}</b></> : ''}. Change your card, download invoices or cancel in Stripe’s secure billing page.</>}</p>
            {!a.open && <form action="/api/portal" method="post"><button className="btn btn-primary btn-sm" type="submit">Manage billing</button></form>}
            {feed && <>
              <h3>Calendar feed</h3>
              <p>Subscribe once and every event you save appears in your calendar, and updates when dates are confirmed. Keep this link private.</p>
              <input className="feed-url" readOnly value={feed} aria-label="Your private calendar feed address" />
              <div className="ev-actions">
                <a className="btn btn-secondary btn-sm" href={feed.replace(/^https?:/, 'webcal:')}>Apple Calendar / Outlook</a>
                <a className="btn btn-secondary btn-sm" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed.replace(/^https?:/, 'webcal:'))}`} target="_blank" rel="noopener noreferrer">Google Calendar<span className="sr-only"> (opens in a new tab)</span></a>
              </div>
            </>}
          </>
        ) : (
          <>
            <p>Your free account covers your shortlist, saved searches and profiles. Membership opens every event in full — venue, price, booking link and speakers — with calendar sync, reminders and new-event emails.</p>
            <Link className="btn btn-primary btn-sm" href="/#pricing">See membership plans</Link>
          </>
        )}
      </section>

      <section className="acc-card">
        <h2>Name and emails</h2>
        <form action="/api/account/prefs" method="post" className="prefs">
          <label>Your name<input name="name" defaultValue={u.name ?? ''} maxLength={80} /></label>
          <label className="toggle"><input type="checkbox" name="newEvents" defaultChecked={u.prefs.newEvents} /> New events: one email when the weekly update adds events {member ? '' : '(members)'}</label>
          <label className="toggle"><input type="checkbox" name="reminders" defaultChecked={u.prefs.reminders} /> Reminders a week before and the day before each saved event {member ? '' : '(members)'}</label>
          <label className="toggle"><input type="checkbox" name="roundup" defaultChecked={Boolean(roundup?.subscribed)} /> The monthly roundup: new events, awards deadlines and news (marketing, optional)</label>
          <p className="muted">Messages from organisers, sponsors and speakers are always emailed to you.{!emailReady() && ' (Email sending isn’t switched on for this site yet.)'}</p>
          <button className="btn btn-primary btn-sm" type="submit">Save</button>
        </form>
      </section>
      <section className="acc-card" id="sessions" aria-labelledby="sessions-h">
        <h2 id="sessions-h">Signed in somewhere you shouldn’t be?</h2>
        <p className="muted">Lost a phone or used a shared computer? This signs your account out on every device, this one included. You can sign straight back in with a new code.</p>
        <form action={signOutEverywhere}><button className="btn btn-secondary btn-sm" type="submit">Sign out everywhere</button></form>
      </section>
    </div>
  );
}
