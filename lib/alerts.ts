// Emails to the team about things happening on the site: enquiries (app/api/enquire) and
// membership changes (app/api/stripe/webhook). They go to ENQUIRIES_TO, or ALERTS_TO if you want
// membership alerts somewhere else. Set either to a comma-separated list for several people.
import { sendEmail } from './email';
import { postSlack, slackReady } from './slack';

export const enquiriesTo = () => process.env.ENQUIRIES_TO || 'hello@theeventsguy.co.uk';
export const alertsTo = () => process.env.ALERTS_TO || enquiriesTo();
/** The public address people see and reply to. Never the private alert inbox above. */
export const publicEmail = () => process.env.PUBLIC_EMAIL || 'hello@theeventsguy.co.uk';
const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

/** Send a short plain-text alert to each address in the list. Never throws. */
/** Team alerts (payments, refunds, cancellations, approvals, admin sign-ins) go to Slack only.
 *  If Slack isn't set up, or a post fails, they fall back to the team inbox so nothing is lost.
 *  (Form enquiries and applications still email the team too, so you can reply to the sender.) */
export async function teamAlert(to: string, subject: string, lines: (string | false | null | undefined)[]) {
  const text = lines.filter(Boolean).join('\n');
  const admin = text.match(/https?:\/\/\S+\/admin\S*/)?.[0], stripeLink = text.match(/https:\/\/dashboard\.stripe\.com\/\S+/)?.[0];
  const posted = slackReady() && await postSlack(subject, lines, admin ? { label: 'Open in Admin', url: admin } : stripeLink ? { label: 'Open in Stripe', url: stripeLink } : undefined).catch(() => false);
  if (posted) return;
  for (const addr of list(to)) await sendEmail({ to: addr, subject, text: slackReady() ? `${text}\n\n(Sent by email because the Slack post failed.)` : text, tag: 'team-alert', hideTo: true }).catch(() => false);
}
