// Viewing windows, shared by server and browser code (no event data in here).
// Visitors: this month. Free accounts: this month in full, the next AHEAD_MONTHS listed.
// Half-yearly members: the 6 months they've paid for, in full. Yearly members: a rolling YEARLY_MONTHS
// months in full (this month plus the next five).
export const YEARLY_MONTHS = 6;
/** Signed-in viewers see listings (name, date, city, organiser) for this month plus this many
 *  months ahead. This month is open in full to everyone; members get more in full (below). */
export const AHEAD_MONTHS = 3;
const ymdParts = (ymd: string) => ymd.split('-').map(Number);
/** The last day listed today: the end of the month AHEAD_MONTHS after this one. */
export const listUntil = (today: string, ahead = AHEAD_MONTHS) => { const [y, m] = ymdParts(today); return new Date(Date.UTC(y, m + ahead, 0)).toISOString().slice(0, 10); };
/** The day a date first appears: the 1st of the month AHEAD_MONTHS before its month. */
export const listsFrom = (ymd: string, ahead = AHEAD_MONTHS) => { const [y, m] = ymdParts(ymd); return new Date(Date.UTC(y, m - 1 - ahead, 1)).toISOString().slice(0, 10); };
/** Yearly members: the last day open in full today (end of the 6th month, counting this one). */
export const yearlyUntil = (today: string) => listUntil(today, YEARLY_MONTHS - 1);
/** Yearly members: the day a date opens in full (the 1st of the month five months before). */
export const yearlyFrom = (ymd: string) => listsFrom(ymd, YEARLY_MONTHS - 1);
/** "Nov 2026 – Feb 2027": the months a signed-in viewer can see listed. */
export const aheadLabel = (today: string) => { const [y, m] = ymdParts(today); const e = ymdParts(listUntil(today)); return `${MONTHS[m - 1]}${y === e[0] ? '' : ` ${y}`} – ${MONTHS[e[1] - 1]} ${e[0]}`; };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Fri 4 Dec" for a release date. Built by hand so server and browser render identical text. */
export const releaseLabel = (ymd: string) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  const y = d.getUTCFullYear() !== new Date().getUTCFullYear() ? ` ${d.getUTCFullYear()}` : '';
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${y}`;
};

// ---------- Quarterly membership (older subscriptions only; new members choose half-yearly) ----------
// A quarterly member sees, in full, every event in the calendar quarter their current billing
// period started in (Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec).
/** "2026-Q4" for a unix time (UK calendar). */
export const quarterOf = (unix: number) => {
  const d = new Date(unix * 1000);
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: 'numeric' }).formatToParts(d);
  const y = p.find(x => x.type === 'year')!.value, m = Number(p.find(x => x.type === 'month')!.value);
  return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
};
const QRE = /^(\d{4})-Q([1-4])$/;
// ---------- Half-yearly membership ----------
// A half-yearly member sees, in full, every event in the 6 months they have paid for: from the
// day their current billing period starts to the day before it renews ("2026-12-08..2027-06-07").
// Outside it they see what a free account sees. Older quarterly subscriptions use a quarter key.
const RRE = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;
const londonDay = (unix: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(unix * 1000));
/** The window a paid period covers: its first day to the day before it renews. */
export const periodWindow = (start: number, end: number) => `${londonDay(start)}..${londonDay(end - 86400)}`;
/** A membership window key: a quarter ("2026-Q4", older quarterly plans) or a date range. */
export const isQuarter = (q: unknown): q is string => typeof q === 'string' && (QRE.test(q) || RRE.test(q));
export const isPeriod = (q: string | null | undefined) => Boolean(q && RRE.test(q));
/** First and last day of the window, as YYYY-MM-DD. */
export const quarterRange = (q: string) => {
  const r = q.match(RRE); if (r) return { from: r[1], to: r[2] };
  const [, y, n] = q.match(QRE)!; const first = (Number(n) - 1) * 3 + 1, last = first + 2;
  const end = new Date(Date.UTC(Number(y), last, 0)).getUTCDate();
  return { from: `${y}-${String(first).padStart(2, '0')}-01`, to: `${y}-${String(last).padStart(2, '0')}-${end}` };
};
const dayLabel = (ymd: string) => { const [y, m, d] = ymd.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
/** "8 Dec 2026 – 7 Jun 2027" (half-yearly) or "Oct – Dec 2026" (quarter). */
export const quarterLabel = (q: string) => {
  const r = q.match(RRE); if (r) return `${dayLabel(r[1])} – ${dayLabel(r[2])}`;
  const [, y, n] = q.match(QRE)!; const i = (Number(n) - 1) * 3;
  return `${MONTHS[i]} – ${MONTHS[i + 2]} ${y}`;
};

/** What the plan is called in sentences: "half-yearly" for a date window, else "quarterly". */
export const windowPlan = (q: string | null | undefined) => (isPeriod(q) ? 'half-yearly' : 'quarterly');
