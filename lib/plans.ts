// Membership plans. Each plan is a recurring Price in Stripe (Products → your product → Add price):
//   Half-yearly: recurring, every 6 months  → STRIPE_PRICE_HALFYEARLY
//   Yearly:      recurring, every 12 months → STRIPE_PRICE_YEARLY
// (Quarterly, every 3 months, is no longer sold; existing quarterly subscriptions keep working.)
// The labels shown on the site come from NEXT_PUBLIC_PRICE_HALFYEARLY / NEXT_PUBLIC_PRICE_YEARLY
// (e.g. "£45") so the page always matches what Stripe charges. Yearly members see a rolling six
// months in full (lib/release.ts), so paying for a year never unlocks the whole year at once.
// Half-yearly members see the 6 months they've paid for, in full, and the free-account view
// outside it.
export type PlanKey = 'halfyearly' | 'yearly';
export type Plan = { key: PlanKey; name: string; price: string; per: string; note: string; priceId: string | undefined; best?: boolean };

export function plans(): Plan[] {
  return [
    { key: 'halfyearly', name: 'Half-yearly', price: process.env.NEXT_PUBLIC_PRICE_HALFYEARLY || '£30', per: '/ every 6 months', note: 'Every event in the 6 months from the day you join, in full. Billed every 6 months; cancel any time.', priceId: process.env.STRIPE_PRICE_HALFYEARLY },
    { key: 'yearly', name: 'Yearly', price: process.env.NEXT_PUBLIC_PRICE_YEARLY || '£50', per: '/ per year', note: `One payment a year, renews automatically; cancel any time. A rolling six months in full.${process.env.NEXT_PUBLIC_YEARLY_SAVING ? ` ${process.env.NEXT_PUBLIC_YEARLY_SAVING}` : ''}`, priceId: process.env.STRIPE_PRICE_YEARLY, best: true },
  ];
}
export const planFor = (key: string | null | undefined) => plans().find(p => p.key === key && p.priceId) ?? null;
export const plansReady = () => plans().some(p => p.priceId);
