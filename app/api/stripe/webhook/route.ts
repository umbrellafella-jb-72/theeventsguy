import { createHmac, timingSafeEqual } from 'node:crypto';
import { siteUrl, planFromInterval, stripe, type MemberPlan } from '@/lib/stripe';
import { claimOnce, storeReady } from '@/lib/store';
import { MAILS, day, emailForCustomer, endMembership, mail, money, newMemberAlert, startMembership, userForCustomer } from '@/lib/lifecycle';
import { setJSON } from '@/lib/store';
import { alertsTo, teamAlert } from '@/lib/alerts';

// Stripe → The Events Guy. Set up in Stripe: Developers → Webhooks → Add endpoint
//   URL:    https://<your-site>/api/stripe/webhook
//   Events: checkout.session.completed, invoice.paid, invoice.payment_failed, invoice.upcoming,
//           customer.subscription.updated, customer.subscription.deleted, charge.refunded
// then put its signing secret in STRIPE_WEBHOOK_SECRET. Every event is checked against that
// signature and handled once, however many times Stripe retries it.

function verified(raw: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=') as [string, string]).filter(p => p.length === 2).map(([k, v]) => [k, v]));
  const all = header.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !all.length) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex'));
  return all.some(sig => { const got = Buffer.from(sig); return got.length === want.length && timingSafeEqual(got, want); });
}

type Obj = Record<string, any>;
const planOf = (o: Obj | undefined | null): string | null => {
  const p = o?.metadata?.plan ?? o?.subscription_details?.metadata?.plan ?? o?.lines?.data?.[0]?.metadata?.plan;
  if (p === 'yearly' || p === 'halfyearly' || p === 'quarterly') return p;
  return planFromInterval(o?.items?.data?.[0]?.price?.recurring ?? o?.lines?.data?.[0]?.price?.recurring);
};

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response('Webhook not configured', { status: 503 });
  const raw = await req.text();
  if (!verified(raw, req.headers.get('stripe-signature'), secret)) return new Response('Bad signature', { status: 400 });
  const evt = JSON.parse(raw) as { id: string; type: string; data: { object: Obj } };
  if (storeReady() && !(await claimOnce(`stripe-evt:${evt.id}`, 30 * 86400))) return Response.json({ received: true, duplicate: true });

  const base = siteUrl(req);
  const o = evt.data.object;
  // Shown in Admin → Emails & forms → Payments, so a webhook that has gone quiet is obvious.
  if (storeReady()) await setJSON('stripe:lastevent', { type: evt.type, at: new Date().toISOString() }).catch(() => null);
  try {
    switch (evt.type) {
      case 'checkout.session.completed': {
        if (o.mode !== 'subscription' || o.status !== 'complete') break;
        const email = (o.customer_details?.email ?? o.customer_email ?? null)?.toLowerCase() ?? null;
        // The real renewal date from Stripe; if Stripe can't be asked, the plan's length in calendar months.
        const until = await periodEnd(o.subscription, planOf(o));
        // Membership goes on an existing account with this email; it never signs anyone in.
        await startMembership(o.customer, await userForCustomer(o.customer, email), until, planOf(o) as MemberPlan | null, Math.floor(Date.now() / 1000));
        // One welcome email per checkout, whether this or the checkout return page gets there first.
        if (email && (!storeReady() || await claimOnce(`welcome:${o.id}`, 90 * 86400))) await mail(email, MAILS.welcome(base, email, planOf(o), until));
        await newMemberAlert(o.id, { email, customer: o.customer, plan: planOf(o), amount: o.amount_total ?? null, currency: o.currency ?? null, live: o.livemode !== false });
        break;
      }
      case 'invoice.paid': {
        const until = o.lines?.data?.[0]?.period?.end;
        if (o.customer && until) await startMembership(o.customer, await userForCustomer(o.customer, o.customer_email ?? null), until, planOf(o) as MemberPlan | null, o.lines?.data?.[0]?.period?.start ?? null);
        break;
      }
      case 'invoice.payment_failed':
        // Members aren't emailed: Stripe sends its own failed-payment email. The team hears only about
        // failed renewals, not a first checkout (a 3D Secure step or a declined card shows on Stripe's page).
        if (o.billing_reason === 'subscription_cycle') {
          const em = await emailForCustomer(o.customer, o.customer_email);
          await teamAlert(alertsTo(), `Renewal payment failed: ${em ?? o.customer}`, [`A renewal payment of ${money(o.amount_due, o.currency)} failed for ${em ?? o.customer}. Stripe will retry and has emailed them.`, o.livemode === false && 'Stripe TEST mode']);
        }
        break;
      case 'invoice.upcoming':
        // Stripe sends this before each renewal (set how many days before in Billing → Subscriptions → Upcoming renewal events).
        if (o.amount_due > 0) await mail(await emailForCustomer(o.customer, o.customer_email), MAILS.renewing(base, money(o.amount_due, o.currency), o.next_payment_attempt ?? o.period_end));
        break;
      case 'customer.subscription.updated': {
        const before = (evt.data as Obj).previous_attributes ?? {};
        if (o.cancel_at_period_end && before.cancel_at_period_end === false)
          { const em = await emailForCustomer(o.customer);
            await mail(em, MAILS.cancelling(base, o.current_period_end));
            await teamAlert(alertsTo(), `Cancellation: ${em ?? o.customer}`, [`${em ?? o.customer} cancelled. Access continues until ${day(o.current_period_end)}.`, o.livemode === false && 'Stripe TEST mode']); }
        break;
      }
      case 'customer.subscription.deleted': {
        const email = await emailForCustomer(o.customer);
        // Only tell them it's ended if they don't still have another active subscription.
        if (await endMembership(o.customer, await userForCustomer(o.customer, email))) {
          await mail(email, MAILS.ended(base));
          await teamAlert(alertsTo(), `Membership ended: ${email ?? o.customer}`, [`${email ?? o.customer}'s membership has ended and access is off.`, o.livemode === false && 'Stripe TEST mode']);
        } else await teamAlert(alertsTo(), `Subscription ended, still a member: ${email ?? o.customer}`, [`One of ${email ?? o.customer}'s subscriptions ended, but they have another active one, so access continues.`, o.livemode === false && 'Stripe TEST mode']);
        break;
      }
      case 'charge.refunded': {
        const email = await emailForCustomer(o.customer, o.billing_details?.email ?? o.receipt_email);
        // A full refund ends access straight away; a partial one is a goodwill credit and doesn't.
        if (o.refunded && o.customer) await endMembership(o.customer, await userForCustomer(o.customer, email), { force: true });
        await mail(email, o.refunded ? MAILS.refunded(base, money(o.amount_refunded, o.currency)) : MAILS.refundedPartial(base, money(o.amount_refunded, o.currency)));
        await teamAlert(alertsTo(), `Refund: ${email ?? o.customer}`, [`${money(o.amount_refunded, o.currency)} refunded to ${email ?? o.customer}${o.refunded ? ' (full refund, access ended)' : ' (partial, access kept)'}.`, o.livemode === false && 'Stripe TEST mode']);
        break;
      }
    }
  } catch (err) {
    console.error(`[stripe] ${evt.type} failed`, err);
    return new Response('Handler error', { status: 500 }); // Stripe retries
  }
  return Response.json({ received: true });
}

/** When the membership paid for at checkout runs out. */
async function periodEnd(subscription: unknown, plan: string | null): Promise<number> {
  const id = typeof subscription === 'string' ? subscription : (subscription as { id?: string } | null)?.id;
  if (id) {
    try { const sub = await stripe<{ current_period_end?: number; items?: { data?: { current_period_end?: number }[] } }>(`/subscriptions/${id}`);
      const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end; if (end) return end; } catch { /* fall back below */ }
  }
  const d = new Date(); d.setMonth(d.getMonth() + (plan === 'yearly' ? 12 : plan === 'halfyearly' ? 6 : 3));
  return Math.floor(d.getTime() / 1000);
}
