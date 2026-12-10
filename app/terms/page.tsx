import Link from 'next/link';
import { PageHero } from '@/components/PageHero';
import { Fill } from '@/components/Fill';
import { OPERATOR } from '@/lib/legal';
import { publicEmail } from '@/lib/alerts';

// Terms and conditions, from Alan's draft of 2 Dec 2026 ("The Events Guy: Terms and Conditions").
// The company name, number and address come from lib/legal.ts and stay highlighted until set.
// Keep this page in step with the plans in lib/plans.ts and the refund handling in the webhook.
export const metadata = { title: 'Terms and conditions — The Events Guy' };
const UPDATED = '10 December 2026';

export default function Terms() {
  const email = publicEmail();
  const mail = <a href={`mailto:${email}`}>{email}</a>;
  return (
    <>
      <PageHero eyebrow="Terms" scene="containers" title="Terms and conditions"
        intro="These terms apply when you buy a membership to The Events Guy guide at theeventsguy.co.uk. By paying for a plan you agree to them." />
      <div className="wrap section prose">
        <p className="muted">Last updated {UPDATED}.</p>

        <h2>1. Who we are</h2>
        <p>The Events Guy is run by <Fill v={OPERATOR.name} /> (“we”, “us”), registered in England and Wales{OPERATOR.companyNo ? <>, company number {OPERATOR.companyNo}</> : null}, at <Fill v={OPERATOR.address} />. You can contact us at {mail}.</p>
        <p>The Events Guy is a paid online guide to industry events: dates, venues, organisers, speakers and related links (“the guide”). These terms cover your membership and your use of the guide. Nothing in them affects your legal rights as a consumer.</p>

        <h2>2. Membership plans and prices</h2>
        <p>Each plan opens events in full for a set window: half-yearly members see every event in the 6 months from the day they join; yearly members see a rolling 6 months ahead, moving on each month. Prices include VAT where it applies.</p>
        <div className="tier-wrap" role="region" aria-label="Membership plans" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Plan</th><th scope="col">Price</th><th scope="col">Access</th></tr></thead>
            <tbody>
              <tr><td>Half-yearly</td><td>£30 every 6 months</td><td>Every event in the 6 months from the day you join, renewing every 6 months until you cancel</td></tr>
              <tr><td>Annual</td><td>£50 a year</td><td>12 months from the day you join, with a rolling 6 months of events open in full at any time</td></tr>
              <tr><td>Annual with launch code</td><td>£25 for the first year</td><td>Same as Annual, then the normal Annual price applies</td></tr>
            </tbody>
          </table>
        </div>
        <ul>
          <li>The launch code is limited to the first 100 people, one use per person, only works on the Annual plan, and is available until 31 December 2026.</li>
          <li>We may change our prices. A new price never applies to a period you have already paid for, and we will email you at least 14 days before it applies to your next renewal.</li>
        </ul>

        <h2>3. Payment, renewal and cancelling</h2>
        <p>Payments are taken by card through Stripe, our payment provider. We never see or store your full card details.</p>
        <ul>
          <li><b>Half-yearly plans renew automatically</b> every 6 months on the same card until you cancel.</li>
          <li><b>Annual plans</b> renew automatically each year until you cancel. We will remind you by email at least 7 days before any annual renewal.</li>
          <li><b>Cancel any time</b> through <Link href="/account#billing">Account → Manage billing</Link> on the site, or by emailing us. Your access continues to the end of the period you have paid for, and you will not be charged again.</li>
          <li>If a payment fails, we may pause your access until it is paid.</li>
        </ul>

        <h2>4. 14-day full refund guarantee</h2>
        <p>If you change your mind, email us within 14 days of your first payment and we will refund you in full, whichever plan you bought and even if you have already used the guide.</p>
        <ul>
          <li><b>Annual renewals</b> are covered too: ask within 14 days of the renewal payment for a full refund of that payment.</li>
          <li><b>Half-yearly renewals</b> are not refunded, but you can cancel at any time to stop the next one.</li>
          <li><b>How to ask:</b> email {mail} from the address on your account, or reply to your receipt. No reason needed.</li>
          <li><b>When you get it:</b> we refund to the card you paid with within 14 days of your request. Your access ends when the refund is made.</li>
          <li><b>Fair use:</b> the guarantee covers one refund per person. We may refuse a refund where we see clear misuse, such as repeated sign-up and refund, or copying the guide in breach of section 5.</li>
        </ul>
        <p>Under the Consumer Contracts Regulations 2013 you would normally lose your legal right to cancel once you start using digital content. This guarantee gives you the same 14 days anyway. After 14 days, your other legal rights still apply if the guide is faulty or not as described.</p>

        <h2>5. Your account and fair use of the guide</h2>
        <p>Your membership is for you alone. You must be 18 or over and give us accurate details.</p>
        <p>You may:</p>
        <ul>
          <li>read the guide and use it to plan which events to attend, sponsor or speak at</li>
          <li>share a single event’s details with a colleague or contact</li>
        </ul>
        <p>You must not:</p>
        <ul>
          <li>share your login, or let anyone else use your account</li>
          <li>copy, download, export, scrape or republish the guide or large parts of it, by hand or with automated tools</li>
          <li>resell the guide or use it to build a competing product or list</li>
          <li>try to get round the paywall or interfere with the site</li>
        </ul>
        <p>If you break these rules we may suspend or close your account. Where the breach is serious, such as scraping or reselling, we may do so without a refund.</p>

        <h2>6. LinkedIn profiles and other people’s details</h2>
        <p>The guide may show the names, job titles and companies of event organisers, speakers and contacts, with links to their public LinkedIn profiles. We include only details they have made public in a professional capacity, so members can find the right people at each event.</p>
        <p><b>How you may use them.</b> You may view these profiles and contact people individually about the events they are involved in, as you would after meeting them at the event. You must follow LinkedIn’s own User Agreement when you do.</p>
        <p><b>You must not:</b></p>
        <ul>
          <li>copy, scrape or export names, profiles or contact details in bulk, or add them to a database, CRM or mailing list</li>
          <li>send unsolicited bulk messages, connection requests or marketing to people listed in the guide</li>
          <li>sell, share or publish these details</li>
          <li>use them for anything unrelated to the events, or in breach of UK data protection law (UK GDPR) or the Privacy and Electronic Communications Regulations</li>
        </ul>
        <p><b>If you are listed.</b> You can ask us to correct or remove your details at any time by emailing <Fill v={OPERATOR.email} />. We will do so within 30 days, and usually much sooner.</p>
        <p>We link to LinkedIn profiles but have no partnership with LinkedIn, which is not responsible for the guide. LinkedIn is a trademark of LinkedIn Corporation.</p>

        <h2>7. Event information and our liability</h2>
        <p>We check the guide carefully, but events are run by other people and details change. Dates, venues, prices, speakers and agendas may be wrong or out of date, and events may be moved or cancelled.</p>
        <ul>
          <li>Always confirm details with the organiser before you book, travel or pay.</li>
          <li>We do not run, sell tickets for or endorse the events listed, and we are not responsible for them or for third-party websites we link to.</li>
          <li>If something in the guide is wrong, tell us and we will correct it.</li>
        </ul>
        <p>Our total liability to you is limited to the amount you paid us in the 12 months before the claim. We are not liable for losses we could not reasonably foresee, or for business losses such as lost profit or opportunity. Nothing in these terms limits liability for death or personal injury caused by our negligence, for fraud, or for anything else the law does not allow us to limit.</p>

        <h2>8. Our content, privacy, changes and contact</h2>
        <p><b>Our content.</b> The guide, its design and its selection of events belong to us. Your membership gives you a personal, non-transferable licence to use it under these terms.</p>
        <p><b>Privacy.</b> We use your name, email and payment details to run your membership, and we handle them as described in our <Link href="/privacy">Privacy Policy</Link>. We hold listed people’s public professional details on the basis of our legitimate interest in running an events guide, as set out in section 6.</p>
        <p><b>Changes to these terms.</b> We may update these terms. We will email members about any important change at least 14 days before it takes effect. If you don’t agree, you can cancel before then.</p>
        <p><b>Law.</b> These terms are governed by the law of England and Wales. If you live elsewhere in the UK, you can also bring a claim in your local courts.</p>
        <p><b>Contact.</b> Questions, refunds or complaints: {mail}. We aim to reply within 2 working days.</p>
      </div>
    </>
  );
}
