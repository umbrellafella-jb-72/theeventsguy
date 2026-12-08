import { NextResponse } from 'next/server';
import { siteUrl, stripe } from '@/lib/stripe';
import { sessionUser } from '@/lib/users';
import { getAccess } from '@/lib/access';
import { planFor } from '@/lib/plans';
import { recordCheckoutError } from '@/lib/paycheck';

// Starts a Stripe Checkout subscription for the chosen plan (half-yearly or yearly) and sends the
// visitor to it. Only the plans configured in lib/plans.ts can be bought: the price id never
// comes from the browser.
export async function POST(req: Request) {
  const base = siteUrl(req);
  const asked = String((await req.formData().catch(() => null))?.get('plan') ?? '');
  const plan = planFor(asked);
  if (!plan) { await recordCheckoutError(asked || 'unknown', 'that plan has no Stripe price set'); return NextResponse.redirect(`${base}/?checkout=failed&plan=${encodeURIComponent(asked)}#pricing`, 303); }
  // Signed in? Tie the subscription to that account (same Stripe customer, same email).
  const u = await sessionUser();
  // Already a member: never start a second subscription (they'd pay twice). Plan changes go
  // through Stripe's billing page instead.
  if ((await getAccess()).paid) return NextResponse.redirect(`${base}/account?already=1#billing`, 303);
  // If Stripe refuses (a wrong or wrong-mode price ID, say), come back with a clear message instead
  // of an error page, and keep the reason for Admin → Emails & forms → Payments.
  let session: { url: string };
  try { session = await stripe<{ url: string }>('/checkout/sessions', {
    method: 'POST',
    body: {
      mode: 'subscription',
      'line_items[0][price]': plan.priceId,
      'metadata[plan]': plan.key,
      'subscription_data[metadata][plan]': plan.key,
      'line_items[0][quantity]': '1',
      allow_promotion_codes: 'true',
      billing_address_collection: 'auto',
      success_url: `${base}/api/checkout/confirm?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/#pricing`,
      ...(u?.customer ? { customer: u.customer } : u ? { customer_email: u.email } : {}),
    },
  }); } catch (e) {
    console.error('[checkout]', plan.key, e);
    await recordCheckoutError(plan.key, String((e as Error).message));
    return NextResponse.redirect(`${base}/?checkout=failed&plan=${plan.key}#pricing`, 303);
  }
  return NextResponse.redirect(session.url, 303);
}
