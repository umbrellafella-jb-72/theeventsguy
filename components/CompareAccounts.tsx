// What each kind of account gets: a plain comparison for the membership section.
// Keep in step with lib/release.ts (who sees what) and the access checks in lib/access.ts.
import Link from 'next/link';
import { AHEAD_MONTHS, YEARLY_MONTHS, media } from '@/lib/data';
import { plans } from '@/lib/plans';

type Cell = { yes?: boolean; no?: boolean; text: string };
const Y = (text = 'Yes'): Cell => ({ yes: true, text });
const N = (text = 'No'): Cell => ({ no: true, text });
const T = (text: string): Cell => ({ text });

export function CompareAccounts({ showActions = true }: { showActions?: boolean }) {
  const half = plans().find(p => p.key === 'halfyearly'), year = plans().find(p => p.key === 'yearly');
  const rows: [string, Cell, Cell, Cell, Cell][] = [
    ['This month’s events', Y('In full'), Y('In full'), Y('In full'), Y('In full')],
    ['Later months', N('Not shown'), T(`Next ${AHEAD_MONTHS} months: name, date, city and organiser`), Y('The 6 months from the day you join, in full'), Y(`A rolling ${YEARLY_MONTHS} months ahead, in full`)],
    ['Venue, price, booking link and speakers', T('This month only'), T('This month only'), Y('Every event in your 6 months'), Y(`Every event in the next ${YEARLY_MONTHS} months`)],
    ['Featured events', Y('In full'), Y('In full'), Y('In full'), Y('In full')],
    ['Save events and searches', N(), Y(), Y(), Y()],
    ['Filter by topic and price', N(), N(), Y(), Y()],
    ['Calendar feed and reminders', N(), N(), Y('Yes, plus new-event emails'), Y('Yes, plus new-event emails')],
    ['Podcasts and webinars', T('3 picks'), T('3 picks'), Y(`All ${media.length}`), Y(`All ${media.length}`)],
    ['Awards finder', T('How many awards match'), Y('Your shortlist, with reasons'), Y('Your shortlist, with reasons'), Y('Your shortlist, with reasons')],
    ['Speaker profile', N(), Y('Yes, once we approve it'), Y('Yes, once we approve it'), Y('Yes, once we approve it')],
    ['Sponsor and organiser roles (sponsorship budgets and contacts)', N(), N('No (approved sponsors excepted)'), Y(), Y()],
  ];
  const cell = (c: Cell, k: number) => (
    <td key={k} className={c.yes ? 'cmp-yes' : c.no ? 'cmp-no' : undefined}>
      {c.yes && <span aria-hidden="true">✓ </span>}{c.no && <span aria-hidden="true">✕ </span>}{c.text}
    </td>
  );
  return (
    <section className="compare" id="membership" aria-labelledby="compare-h">
      <h2 id="compare-h">What each account gets</h2>
      <p className="muted">Browse without signing in, create a free account with just your email, or become a member for every event in full.</p>
      <div className="tier-wrap cmp-wrap" role="region" aria-labelledby="compare-h" tabIndex={0}>
        <table className="cmp">
          <thead>
            <tr>
              <th scope="col" className="cmp-feat">Feature</th>
              <th scope="col">Visitor<span>Not signed in</span></th>
              <th scope="col">Free account<span>£0, sign up with email</span></th>
              <th scope="col" className="cmp-paid">Half-yearly<span>{half ? `${half.price} ${half.per.replace(/^\/\s*/, '')}` : '£30 every 6 months'}</span></th>
              <th scope="col" className="cmp-paid">Yearly<span>{year ? `${year.price} ${year.per.replace(/^\/\s*/, '')}` : '£50 a year'}</span></th>
            </tr>
          </thead>
          <tbody>{rows.map(([f, ...cs]) => <tr key={f}><th scope="row" className="cmp-feat">{f}</th>{cs.map(cell)}</tr>)}</tbody>
        </table>
      </div>
      {showActions && <p className="cmp-actions"><Link className="btn btn-secondary btn-sm" href="/login?mode=join">Create a free account</Link> <Link className="btn btn-primary btn-sm" href="/#pricing">See membership plans</Link></p>}
    </section>
  );
}
