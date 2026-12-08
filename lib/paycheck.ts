// Admin → Emails & forms → Payments: checks each plan's Stripe price is usable for checkout, in
// plain words, and keeps the last checkout error so a failed "Choose yearly" can be explained.
import { stripe } from './stripe';
import { plans } from './plans';
import { getJSON, setJSON, storeReady } from './store';

export type Check = { ok: 'ok' | 'warn' | 'bad'; text: string };
type Price = { id: string; active: boolean; livemode: boolean; type: string; currency: string; unit_amount: number | null; recurring: { interval: string; interval_count: number } | null; product: string };

const money = (p: Price) => p.unit_amount == null ? 'a custom amount' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: p.currency.toUpperCase() }).format(p.unit_amount / 100);
const every = (r: Price['recurring']) => !r ? 'one-off' : r.interval_count === 1 ? `every ${r.interval}` : `every ${r.interval_count} ${r.interval}s`;

export async function paymentChecks(): Promise<Check[]> {
  const out: Check[] = [];
  const key = process.env.STRIPE_SECRET_KEY ?? '';
  if (!key) return [{ ok: 'bad', text: 'Stripe isn’t set up: add STRIPE_SECRET_KEY in Vercel, then redeploy.' }];
  const live = /^(sk|rk)_live_/.test(key);
  out.push({ ok: 'ok', text: `Stripe key is set (${live ? 'LIVE mode: real payments' : 'test / sandbox mode'}).` });
  for (const pl of plans()) {
    const env = pl.key === 'halfyearly' ? 'STRIPE_PRICE_HALFYEARLY' : 'STRIPE_PRICE_YEARLY';
    if (!pl.priceId) { out.push({ ok: 'bad', text: `${pl.name}: ${env} isn’t set, so the plan shows “Not available yet”. Add the price ID in Vercel and redeploy.` }); continue; }
    if (!pl.priceId.startsWith('price_')) { out.push({ ok: 'bad', text: `${pl.name}: ${env} is “${pl.priceId.slice(0, 12)}…”, which isn’t a price ID. It should start price_ (a prod_ ID is the product, not the price). Open the product in Stripe, click the ${pl.name.toLowerCase()} price and copy its ID.` }); continue; }
    try {
      const p = await stripe<Price>(`/prices/${encodeURIComponent(pl.priceId)}`);
      const want = pl.key === 'halfyearly' ? { interval: 'month', count: 6 } : { interval: 'year', count: 1 };
      const problems = [
        !p.active && 'the price is archived in Stripe',
        p.type !== 'recurring' && 'it’s a one-off price; it needs to be Recurring',
        p.recurring && (p.recurring.interval !== want.interval || p.recurring.interval_count !== want.count) && `it bills ${every(p.recurring)}; it should be ${want.count === 1 ? `every ${want.interval}` : `every ${want.count} ${want.interval}s`}`,
        p.livemode !== live && `it’s a ${p.livemode ? 'live' : 'test'}-mode price but the key is ${live ? 'live' : 'test'}: create the price in the same mode as the key`,
      ].filter(Boolean);
      out.push(problems.length
        ? { ok: 'bad', text: `${pl.name} (${env}): ${problems.join('; ')}.` }
        : (() => {
            const shown = Number(pl.price.replace(/[^0-9.]/g, '')), charged = p.unit_amount == null ? NaN : p.unit_amount / 100;
            return shown && charged && shown !== charged
              ? { ok: 'warn' as const, text: `${pl.name}: Stripe charges ${money(p)} ${every(p.recurring)} but the site shows “${pl.price}”. Change the price in Stripe, or set NEXT_PUBLIC_PRICE_${pl.key.toUpperCase()} in Vercel, so they match.` }
              : { ok: 'ok' as const, text: `${pl.name}: ${money(p)} ${every(p.recurring)}, shown on the site as “${pl.price}”. Ready for checkout.` };
          })());
    } catch (e) {
      const msg = String((e as Error).message);
      out.push({ ok: 'bad', text: /No such price/i.test(msg)
        ? `${pl.name} (${env}): Stripe can’t find ${pl.priceId} with this key. It was probably made in the other mode (sandbox vs live) or another Stripe account, or the ID has a typo.`
        : `${pl.name}: couldn’t check the price (${msg}).` });
    }
  }
  out.push(process.env.STRIPE_WEBHOOK_SECRET ? { ok: 'ok', text: 'Webhook signing secret is set (STRIPE_WEBHOOK_SECRET).' } : { ok: 'bad', text: 'STRIPE_WEBHOOK_SECRET isn’t set: renewals, cancellations and refunds won’t reach the site.' });
  const ev = storeReady() ? await getJSON<{ type: string; at: string }>('stripe:lastevent').catch(() => null) : null;
  out.push(ev
    ? { ok: 'ok', text: `Last message from Stripe’s webhook: ${ev.type}, ${new Date(ev.at).toLocaleString('en-GB', { timeZone: 'Europe/London' })}.` }
    : { ok: 'bad', text: 'No message has arrived from Stripe’s webhook yet. In Stripe → Developers → Webhooks, check the endpoint is https://theeventsguy.co.uk/api/stripe/webhook (in the same mode as your key), and that STRIPE_WEBHOOK_SECRET is that endpoint’s signing secret. The endpoint’s “Event deliveries” tab shows why any failed.' });
  const last = await lastCheckoutError();
  if (last) out.push({ ok: 'warn', text: `Last checkout that failed: ${last.plan}, ${new Date(last.at).toLocaleString('en-GB', { timeZone: 'Europe/London' })}: ${last.message}` });
  return out;
}

type LastError = { plan: string; message: string; at: string };
export async function recordCheckoutError(plan: string, message: string) {
  if (storeReady()) await setJSON('checkout:lasterror', { plan, message: message.slice(0, 400), at: new Date().toISOString() } satisfies LastError).catch(() => null);
}
export const lastCheckoutError = async () => (storeReady() ? await getJSON<LastError>('checkout:lasterror').catch(() => null) : null);
