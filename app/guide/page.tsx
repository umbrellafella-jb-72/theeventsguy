import { hiddenSheetSpeakers } from '@/lib/portal';
import { storeReady } from '@/lib/store';
import { quarterLabel, windowPlan } from '@/lib/release';
import Guide from '@/components/Guide';
import { getAccess } from '@/lib/access';
import { sessionUser } from '@/lib/users';
import { AHEAD_MONTHS, YEARLY_MONTHS, currentMonthKey, events, eventsFor, monthSummaries, speakersByEvent, taxonomy, todayKey } from '@/lib/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'The guide — The Events Guy' };

export default async function GuidePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const access = await getAccess();
  const user = await sessionUser();
  // Filters from the address (saved searches and shared links): f_<group>=a|b
  const initialSel: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(sp)) if (k.startsWith('f_') && v) initialSel[k.slice(2)] = v.split('|');
  const summaries = monthSummaries(access.view === true);
  const preview = currentMonthKey();
  // Members get every event in full. Everyone else gets the public teaser of each event, plus
  // the free month's and featured events in full. Locked details never reach the browser.
  // Visitors who haven't registered see only this month (plus featured events) — the rest isn't sent at all.
  const visitorLocked = !access.paid && !user;
  // Free accounts and members see this month plus AHEAD_MONTHS listed (yearly: YEARLY_MONTHS in full; half-yearly: their paid 6 months in full).
  const visible = eventsFor(access.view, preview, Boolean(user));
  // First landing (no month, search or filters in the address) shows a 3-event snapshot.
  const snapshot = !Object.keys(sp).some(k => k === 'month' || k === 'q' || k === 'from' || k === 'to' || k.startsWith('f_'));
  const wanted = sp.month && (summaries.some(s => s.key === sp.month) || (sp.month === 'all' && !visitorLocked)) ? sp.month : null;
  const initialMonth = wanted ?? (access.paid ? 'all' : preview);

  return (
    <>
      <div className="wrap guide-top">
        <h1>Ecommerce events, month by month</h1>
        <p className="muted" style={{ margin: '8px 0 0' }}>
          {events.length} events and awards across the UK, Ireland and Europe. Everyone sees this month in full. A free account also lists the next {AHEAD_MONTHS} months; half-yearly members get the 6 months they’ve paid for in full and yearly members a rolling {YEARLY_MONTHS} months in full.
        </p>
        {sp.welcome && <p className="note banner" role="status">You’re in. Every month is now unlocked — welcome to The Events Guy.</p>}
        {sp.restored && <p className="note banner" role="status">Access restored on this device.</p>}
        {sp.savedSearch && <p className="note banner" role="status">Search saved. Find it any time in <a href="/account#searches">your account</a>.</p>}
      </div>
      <Guide
        events={visible}
        summaries={summaries}
        taxonomy={taxonomy}
        paid={access.paid}
        quarter={access.quarter ? quarterLabel(access.quarter) : null}
        windowPlan={windowPlan(access.quarter)}
        previewMonth={preview}
        initialMonth={initialMonth}
        today={todayKey()}
        paymentsReady={access.paymentsReady}
        speakers={speakersByEvent(storeReady() ? await hiddenSheetSpeakers() : undefined)}
        priceLabel={process.env.NEXT_PUBLIC_PRICE_LABEL || 'monthly'}
        visitorLocked={visitorLocked}
        snapshot={snapshot}
        canSave={Boolean(user) || access.paid}
        signedIn={Boolean(user)}
        initial={{ q: sp.q, from: sp.from, to: sp.to, past: sp.past === '1', sel: initialSel }}
      />
    </>
  );
}
