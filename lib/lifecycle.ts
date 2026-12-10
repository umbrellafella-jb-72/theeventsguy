// Membership emails and access changes driven by Stripe's webhook (app/api/stripe/webhook).
import { claimOnce, del, getValue, setValue, storeReady } from './store';
import { getUser, loginToken, saveUser, userByEmail, type User } from './users';
import { sendEmail } from './email';
import { renderNotice, type TemplateKey } from './templates';
import { stripe } from './stripe';

/** Customers whose membership ended early (cancelled now, or fully refunded): their access cookie stops working. */
export const endedKey = (customer: string) => `ended:${customer}`;
export async function membershipEnded(customer: string): Promise<boolean> {
  if (!storeReady()) return false;
  try { return Boolean(await getValue(endedKey(customer))); } catch { return false; }
}

export async function emailForCustomer(customer: string, hint?: string | null): Promise<string | null> {
  if (hint) return hint.toLowerCase();
  try { const e = (await stripe<{ email: string | null }>(`/customers/${customer}`)).email; if (e) return e.toLowerCase(); } catch { /* fall back to the account */ }
  // Fall back to the account linked to this customer.
  const id = storeReady() ? await getValue(`cust:${customer}`).catch(() => null) : null;
  const u = id ? await getUser(id) : null;
  return u?.email ?? null;
}
export async function userForCustomer(customer: string, email: string | null): Promise<User | null> {
  if (!storeReady()) return null;
  const id = await getValue(`cust:${customer}`);
  if (id) { const u = await getUser(id); if (u) return u; }
  return email ? userByEmail(email) : null;
}
export async function rememberCustomer(customer: string, userId: string) { if (storeReady()) await setValue(`cust:${customer}`, userId); }

/** Membership is live again (new or renewed): clear any early-end marker. */
export async function startMembership(customer: string, u: User | null, paidUntil: number, plan?: 'halfyearly' | 'quarterly' | 'yearly' | null, periodStart?: number | null) {
  if (!storeReady()) return;
  await del(endedKey(customer));
  if (u) {
    await rememberCustomer(customer, u.id);
    // Take the account's plan, dates and quarter from Stripe as a whole (the longest-running
    // subscription), not from this one event: someone with two subscriptions must never end up
    // with one's plan and the other's dates.
    const { refreshMembership } = await import('./membership');
    const fresh = await refreshMembership({ ...u, customer: u.customer ?? customer });
    if (fresh.paidUntil >= paidUntil) return;
    // Stripe couldn't be checked: fall back to this event, but only if it's the later one.
    if (paidUntil >= u.paidUntil) await saveUser({ ...u, customer, paidUntil, ...(plan ? { plan } : {}), ...(periodStart ? { periodStart } : {}) });
  }
}
/** A subscription ended. Access stops, unless the account still has another active subscription
 *  in Stripe (e.g. they cancelled an old plan after buying a new one). force: end it regardless
 *  (a full refund). Returns whether access actually ended. */
export async function endMembership(customer: string, u: User | null, o: { force?: boolean } = {}): Promise<boolean> {
  if (!storeReady()) return false;
  if (u && !o.force) {
    const { refreshMembership } = await import('./membership');
    const fresh = await refreshMembership(u);
    if (fresh.paidUntil > Date.now() / 1000) { if (fresh.customer) await del(endedKey(fresh.customer)); return false; }
  }
  await setValue(endedKey(customer), new Date().toISOString());
  if (u) await saveUser({ ...(await getUser(u.id)) ?? u, paidUntil: Math.floor(Date.now() / 1000) });
  return true;
}

const day = (unix: number) => new Date(unix * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
const money = (pence: number, cur = 'gbp') => new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur.toUpperCase() }).format(pence / 100);

// Membership emails: the words live in lib/templates (editable in Admin → Emails & forms); this
// only supplies the values and the button link for each one.
type Mail = { key: TemplateKey; vars: Record<string, string>; url?: string };
export const MAILS = {
  welcome: (base: string, email: string, plan: string | null, until: number): Mail => ({ key: 'welcome', url: `${base}/api/login/verify?token=${encodeURIComponent(loginToken(email))}&next=/welcome`, vars: {
    plan: plan === 'halfyearly' ? 'half-yearly' : plan ?? 'membership', until: day(until),
    access: plan === 'halfyearly'
      ? `Every event and award from today to ${day(until - 86400)} is open in full now: venue, prices, booking links and speakers. Save events to your shortlist and they’ll go straight into your calendar.`
      : plan === 'quarterly'
      ? 'Every event and award in the calendar quarter you joined is open in full now: venue, prices, booking links and speakers. Save events to your shortlist and they’ll go straight into your calendar.'
      : 'Every event in this month and the next five is open in full: venue, prices, booking links and speakers, moving on a month at a time. Save events to your shortlist and they’ll go straight into your calendar.',
  } }),
  paymentFailed: (base: string, amount: string): Mail => ({ key: 'paymentFailed', url: `${base}/account#membership`, vars: { amount } }),
  renewing: (base: string, amount: string, on: number): Mail => ({ key: 'renewing', url: `${base}/account#membership`, vars: { amount, date: day(on) } }),
  cancelling: (base: string, until: number): Mail => ({ key: 'cancelling', url: `${base}/account#membership`, vars: { until: day(until) } }),
  ended: (base: string): Mail => ({ key: 'ended', url: `${base}/#pricing`, vars: {} }),
  refunded: (base: string, amount: string): Mail => ({ key: 'refunded', url: `${base}/account`, vars: { amount } }),
  refundedPartial: (base: string, amount: string): Mail => ({ key: 'refunded_partial', url: `${base}/account`, vars: { amount } }),
};
export { day, money };

export async function mail(to: string | null, m: Mail) {
  if (!to) return false;
  const r = await renderNotice(m.key, m.vars, m.url);
  return sendEmail({ to, subject: r.subject, text: r.text, html: r.html, tag: m.key });
}

/** Tell the team (email and Slack) about a new member, once per checkout: the checkout return page
 *  and Stripe's webhook both call this, and whichever runs first sends it. */
export async function newMemberAlert(sessionId: string, o: { email: string | null; customer: string; plan: string | null; amount: number | null; currency: string | null; live: boolean }) {
  if (storeReady() && !(await claimOnce(`member-alert:${sessionId}`, 90 * 86400))) return;
  const { alertsTo, teamAlert } = await import('./alerts');
  await teamAlert(alertsTo(), `New member: ${o.email ?? o.customer}${o.plan ? ` (${o.plan})` : ''}`, [
    `${o.email ?? 'No email'} subscribed${o.plan ? ` on the ${o.plan} plan` : ''}.`,
    o.amount != null && `Paid: ${money(o.amount, o.currency ?? 'gbp')}`,
    !o.live && 'Stripe TEST mode',
    `Stripe customer: https://dashboard.stripe.com/${o.live ? '' : 'test/'}customers/${o.customer}`]);
}
