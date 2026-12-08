import { ProtectedForm } from '@/components/forms/ProtectedForm';
import { recaptchaSiteKey } from '@/lib/recaptcha';
import { formCopy } from '@/lib/forms';
import Link from 'next/link';
import { PageHero } from '@/components/PageHero';
import { GuyPortrait } from '@/components/Art';
import { AwardsQuiz } from '@/components/AwardsQuiz';
import { MarketingOptIn } from '@/components/MarketingOptIn';
import { getAccess } from '@/lib/access';
import { sessionUser } from '@/lib/users';
import { AHEAD_MONTHS, eventHref, fullFor, visibleTo } from '@/lib/data';
import { entryInfo } from '@/lib/awards';
import { matchAwards } from '@/lib/award-match';
import { labelFor, readAnswers, summary } from '@/lib/award-quiz';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'What awards should we enter? — The Events Guy', description: 'Answer five questions and get a shortlist of ecommerce awards that fit — then get help choosing and writing your entries.' };

export default async function AwardFinder({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const a = readAnswers(sp);
  const access = await getAccess();
  const copy = await formCopy('awards');
  const user = await sessionUser();
  // Visitors who haven't registered get the count, not the names (they only see this month elsewhere).
  const canSee = access.paid || Boolean(user);
  const here = `/awards/finder?${new URLSearchParams(Object.entries(sp).filter(([k]) => k !== 'sent').map(([k, v]) => [k, String(v)]))}`;
  const all = a ? matchAwards(a, 12) : [];
  // Accounts see matches within the listing window; the rest are counted, not named.
  const inWindow = all.filter(m => visibleTo(m.e, access.view, Boolean(user)));
  const matches = canSee ? inWindow.slice(0, 6) : all.slice(0, 6);
  const later = canSee ? all.length - inWindow.length : 0;
  const today = new Date().toISOString().slice(0, 10);
  const sent = sp.sent === '1';

  return (
    <>
      <PageHero eyebrow="Awards finder" scene="chimneys" title="What awards should we enter?"
        intro="Five quick questions. We’ll match you to the ecommerce awards that fit what you’ve done, where you want to win and when you could be ready — then help with the entries if you want it." />
      <div className="wrap section finder">
        {!a ? (
          <AwardsQuiz />
        ) : (
          <>
            <section id="results" aria-labelledby="results-title">
              <div className="section-head">
                <h2 id="results-title">{matches.length ? `Your shortlist: ${matches.length} award${matches.length === 1 ? '' : 's'}` : 'Nothing’s a close match yet'}</h2>
                <Link className="btn btn-ghost btn-sm" href="/awards/finder">Start again</Link>
              </div>
              <p className="muted finder-answers">{labelFor('who', a.who)} · {a.goals.map(g => labelFor('goals', g)).join(', ')} · {a.where.map(w => labelFor('where', w)).join(', ')} · {labelFor('sector', a.sector)} · ready {labelFor('when', a.when).toLowerCase()}</p>
              {matches.length > 0 && !canSee ? (
                <div className="lock-panel">
                  <h3>We found {matches.length} award{matches.length === 1 ? '' : 's'} that fit you</h3>
                  <p>Create a free account to see your shortlist: which awards, when the ceremonies are and why each one fits.</p>
                  <div className="lock-actions"><Link className="btn btn-primary" href={`/login?next=${encodeURIComponent(`${here}#results`)}`}>Register free to see them</Link></div>
                </div>
              ) : matches.length > 0 ? (
                <ol className="finder-list">
                  {matches.map((m, i) => {
                    const full = fullFor(m.e, access.view);
                    const entry = entryInfo(m.e.entryDeadline, today) as { label: string };
                    return (
                      <li key={m.e.id} className="finder-item">
                        <span className="finder-rank">{i + 1}</span>
                        <div>
                          <h3><Link href={eventHref(m.e)}>{m.e.name}</Link></h3>
                          <p className="muted">Ceremony {m.e.dates} · {m.e.city}{m.e.organiser ? ` · ${m.e.organiser}` : ''}</p>
                          <p className="finder-why"><b>Why it fits:</b> {m.reasons.join(' · ') || 'Broad categories that suit you'}</p>
                          {full
                            ? <p className="finder-entry">{entry.label}{m.e.entryUrl ? <> · <a href={m.e.entryUrl} target="_blank" rel="noopener noreferrer">How to enter<span className="sr-only"> (opens in a new tab)</span></a></> : null}</p>
                            : <p className="finder-entry muted">{m.entryOpen ? 'Entries open' : 'Entry dates to come'} — {access.paid ? 'deadline, fees and judges open 6 months ahead on the yearly plan' : <>members see the deadline, fees and judges. <Link href="/#pricing">Join</Link></>}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : later > 0 ? null : (
                <p>Try widening where you want to win, or what you’d like recognised. Or tell us below and we’ll suggest some by hand.</p>
              )}
              {canSee && later > 0 && <p className="note">{later} more award{later === 1 ? '' : 's'} that fit you {later === 1 ? 'is' : 'are'} listed nearer the time — awards appear {AHEAD_MONTHS} months before the month of their entry deadline or ceremony. Come back, or ask us below.</p>}
            </section>

            <section id="enquire" className="finder-enquire" aria-labelledby="enq-title">
              <GuyPortrait size={120} className="finder-guy" />
              {sent ? (
                <div><h2 id="enq-title">{copy.thanksHeading}</h2><p className="muted">{copy.thanksText}</p></div>
              ) : (
                <ProtectedForm to="/api/enquire" className="enquiry" siteKey={recaptchaSiteKey()} action="enquiry">
                  <div className="hp" aria-hidden="true"><label>Leave this empty<input name="eg_hp_check" tabIndex={-1} autoComplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" /></label></div>
                  <h2 id="enq-title">{copy.heading}</h2>
                  {copy.intro && <p className="muted">{copy.intro}</p>}
                  <input type="hidden" name="from" value="awards" />
                  <input type="hidden" name="interest" value="Awards entry advice" />
                  <input type="hidden" name="quiz" value={summary(a)} />
                  {canSee && <input type="hidden" name="shortlist" value={matches.map(m => m.e.name).join('; ')} />}
                  <input type="hidden" name="back" value={here} />
                  <div className="field-row">
                    <label>Name<input name="name" required autoComplete="name" /></label>
                    <label>Work email<input name="email" type="email" required autoComplete="email" /></label>
                  </div>
                  <label>Company<input name="company" autoComplete="organization" /></label>
                  <label>{copy.messageLabel}<textarea name="message" rows={3} placeholder="The campaign or result you’re proudest of, budget for entry fees, deadlines you’re working to…" /></label>
                  <MarketingOptIn />
                  <button className="btn btn-primary" type="submit">{copy.button}</button>
                </ProtectedForm>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}
