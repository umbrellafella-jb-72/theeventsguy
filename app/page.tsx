import Link from 'next/link';
import { GuyPortrait, KnotRule, PortScene, Triskele } from '@/components/Art';
import { EventCard } from '@/components/EventCard';
import { FeaturedHero } from '@/components/FeaturedHero';
import { sessionUser } from '@/lib/users';
import { CharityCallout } from '@/components/CharityCallout';
import { CHARITY } from '@/lib/charity';
import { getAccess } from '@/lib/access';
import { YEARLY_MONTHS, currentMonthKey, eventsIn, events, featuredFirst, media, monthLabel, monthSummaries, quarterSummaries, todayKey } from '@/lib/data';
import { plans } from '@/lib/plans';
import { YearAhead } from '@/components/YearAhead';
import { publicEmail } from '@/lib/alerts';
import { CompareAccounts } from '@/components/CompareAccounts';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ checkout?: string; plan?: string; signedout?: string }> }) {
  const sp = await searchParams;
  const access = await getAccess();
  const summaries = monthSummaries();
  const cur = currentMonthKey();
  const today = todayKey();
  const notPast = (e: (typeof events)[number]) => !(e.months.length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(e.sortKey) && e.sortKey < today);
  const thisMonth = eventsIn(cur).filter(notPast);
  const upcoming = featuredFirst(thisMonth).slice(0, 3);
  // Featured (Partner) events are shown in full to everyone, here and across the site.
  // The hero shows the soonest upcoming featured event.
  const heroEvent = events.filter(e => e.featured && notPast(e)).sort((a, b) => (a.sortKey || '9').localeCompare(b.sortKey || '9'))[0] ?? null;
  const featured = events.filter(e => e.featured && notPast(e) && !upcoming.includes(e) && e !== heroEvent).sort((a, b) => (a.sortKey || '9').localeCompare(b.sortKey || '9')).slice(0, 4);
  const countries = new Set(events.filter(e => e.area === 'Europe' && e.region !== 'Location TBC').map(e => e.region)).size;
  const awards = events.filter(e => e.format === 'Awards').length;
  const user = await sessionUser();

  return (
    <>
      {sp.signedout === 'all' && <div className="wrap"><p className="note banner" role="status">You’re signed out on every device. Sign in again whenever you like with a new code.</p></div>}
      <section className="hero">
        <div className="wrap hero-grid">
          <GuyPortrait className="hero-guy" size={300} />
          <div className="hero-copy">
          <div className="eyebrow"><Triskele size={18} tone="torc" ground="harbour" ring={false} />UK, Ireland & Europe · updated weekly</div>
          <h1>Every ecommerce event worth knowing, month by month.</h1>
          <p>Conferences, expos, meetups, retailer dinners and awards nights — from ExCeL to Barcelona — tagged by area, format, topic and price, plus the podcasts and webinars worth your time between them.</p>
          <div className="hero-actions">
            <Link className="btn btn-primary" href="/guide">{access.paid ? 'Open the guide' : `See ${monthLabel(cur)} free`}</Link>
            {!access.paid && <a className="btn btn-secondary" href="#pricing">Subscribe</a>}
          </div>
          <div className="stats">
            <div><b>{events.length}</b><span>events listed</span></div>
            <div><b>{countries}</b><span>European countries</span></div>
            <div><b>{awards}</b><span>awards with deadlines</span></div>
            <div><b>{media.length}</b><span>podcasts & webinars</span></div>
          </div>
          </div>
        </div>
        <PortScene className="hero-scene" />
      </section>

      <CharityCallout />

      <FeaturedHero e={heroEvent} paid={access.paid} canSave={Boolean(user) || access.paid} today={today} />

      <div className="wrap">
        <section className="section">
          <div className="section-head">
            <h2>The year ahead</h2>
            <span className="muted">{access.paid ? 'Pick a month or quarter to dive in' : user ? `See what’s on every month — ${monthLabel(cur)} is open in full` : <>{monthLabel(cur)} is free to browse — <Link href="/login?next=/guide">register free</Link> to see every month</>}</span>
          </div>
          <YearAhead cur={cur} paid={access.paid} months={summaries.map(({ key, label, count, confirmed, free }) => ({ key, label, count, confirmed, free }))} quarters={quarterSummaries()} />
        </section>

        {upcoming.length > 0 && (
          <section className="section">
            <div className="section-head">
              <h2>Coming up this month</h2>
              <Link href={`/guide?month=${cur}`} className="btn btn-ghost btn-sm">All {thisMonth.length} in {monthLabel(cur)} →</Link>
            </div>
            <div className="ev-list">{upcoming.map(e => <EventCard key={e.id} e={e} month={cur} paid={access.paid} />)}</div>
          </section>
        )}

        {featured.length > 0 && (
          <section className="section">
            <div className="section-head"><h2>Featured events</h2><Link href="/services#enquire" className="btn btn-ghost btn-sm">Feature your event →</Link></div>
            <div className="ev-list">{featured.map(e => <EventCard key={e.id} e={e} month={null} paid={access.paid} />)}</div>
          </section>
        )}

        <KnotRule />

        {!access.paid && (
          <section className="pricing" id="pricing">
            <div>
              <h2 style={{ fontSize: 32, lineHeight: '38px', marginBottom: 16 }}>Plan your events year properly</h2>
              <div className="faq">
                <details open><summary>What’s in the guide?</summary><p>Every UK, Irish and European ecommerce, retail and digital marketing event we can find — big expos, invite-only retailer dinners, regional meetups, awards with their entry deadlines — plus a directory of podcasts and webinars.</p></details>
                <details><summary>How fresh is it?</summary><p>The listings are re-checked and updated every week. Each event shows whether its date is confirmed by the organiser, tentative (projected from last year) or still to be announced.</p></details>
                <details><summary>How do the tags work?</summary><p>Each event has an area (UK & Ireland or Europe), one format (conference, expo, meetup, dinner, awards…), any number of topics (AI, Shopify, DTC, payments, agencies…), a region or country and a price band. Combine them to narrow the year to what matters to you.</p></details>
                <details><summary>What does each plan open up?</summary><p><b>Half-yearly:</b> every event and award in the 6 months from the day you join opens in full straight away; each renewal opens the next 6 months. <b>Yearly:</b> a rolling {YEARLY_MONTHS} months in full, this month and the next five, moving on a month at a time (awards go by their entry deadline or ceremony, whichever comes first).</p></details>
                <details><summary>What does a free account show?</summary><p>This month in full, and the next three months listed: each event’s name, date, city and organiser. You can save events and searches, and set up a speaker, sponsor or organiser profile. Upgrade any time for full details.</p></details>
                <details><summary>Can I cancel?</summary><p>Yes, any time from your account. You keep access until the end of the period you’ve paid for.</p></details>
              </div>
            </div>
            <div className="plans">
              <ul className="ticks plans-ticks">
                <li>Every event’s venue, price, booking link, speakers and sponsors — the 6 months you’ve paid for on the half-yearly plan, or a rolling {YEARLY_MONTHS} months on the yearly plan</li>
                <li>Plan ahead: the next three months listed whatever your plan, so you can save early</li>
                <li>Awards deadlines, judges, fees and entry links</li>
                <li>The full podcasts & webinars directory</li>
                <li>Calendar sync, reminders and new-event emails</li>
                <li>{CHARITY.share} of your subscription goes to {CHARITY.name}</li>
              </ul>
              {sp.checkout === 'failed' && <p className="note banner" role="alert">Sorry, we couldn’t start the {sp.plan === 'yearly' ? 'yearly' : sp.plan === 'halfyearly' ? 'half-yearly' : ''} checkout just now, and you haven’t been charged. Please try again in a few minutes, or email {publicEmail()}.</p>}
              <div className="plan-grid">
                {plans().map(pl => (
                  <div key={pl.key} className={`price-card plan${pl.best ? ' is-best' : ''}`}>
                    <span className={`badge ${pl.best ? 'badge-torc' : 'badge-glen'}`}>{pl.best ? 'Best value' : 'Flexible'}</span>
                    <h3 className="plan-name">{pl.name}</h3>
                    <div className="amount">{pl.price}<span className="per"> {pl.per}</span></div>
                    <p className="muted plan-note">{pl.note}</p>
                    {access.paymentsReady && pl.priceId
                      ? <form action="/api/checkout" method="post"><input type="hidden" name="plan" value={pl.key} /><button className={`btn ${pl.best ? 'btn-primary' : 'btn-secondary'}`} type="submit" style={{ width: '100%' }}>Choose {pl.name.toLowerCase()}</button></form>
                      : <p className="note">Not available yet.</p>}
                  </div>
                ))}
              </div>
              <p className="muted plans-foot">Half-yearly covers the 6 months from the day you join; yearly a rolling {YEARLY_MONTHS} months. By choosing a plan you agree to our <Link href="/terms">terms and conditions</Link>, including the 14-day refund guarantee. Already a member? <Link href="/login">Sign in</Link>.</p>
            </div>
          </section>
        )}

        <CompareAccounts showActions={!access.paid} />
      </div>
    </>
  );
}
