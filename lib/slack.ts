// New enquiries, applications, approvals and membership events posted to a Slack channel, as well
// as emailed. Uses a Slack "incoming webhook": a private URL that posts into one channel, set as
// SLACK_WEBHOOK_URL in Vercel (never shown on the site). If it isn't set, nothing is posted.
// Posting never blocks or breaks the form that triggered it.
import { logSend } from './email';

export const slackReady = () => /^https:\/\/hooks\.slack\.com\/(services|triggers)\//.test(process.env.SLACK_WEBHOOK_URL ?? '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Post a message: a bold title, the detail lines, and an optional button (e.g. "Open the lead"). */
export async function postSlack(title: string, lines: (string | false | null | undefined)[], button?: { label: string; url: string }): Promise<boolean> {
  if (!slackReady()) return false;
  const body = esc(lines.filter(Boolean).join('\n').trim()).slice(0, 2900);
  const payload = {
    text: title, // shown in notifications
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `*${esc(title)}*` } },
      ...(body ? [{ type: 'section', text: { type: 'mrkdwn', text: body } }] : []),
      ...(button ? [{ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: button.label.slice(0, 70) }, url: button.url, style: 'primary' }] }] : []),
    ],
  };
  let ok = false, error: string | null = null;
  try {
    const r = await fetch(process.env.SLACK_TEST_BASE || process.env.SLACK_WEBHOOK_URL!, // SLACK_TEST_BASE: local tests only
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(5000) });
    ok = r.ok; if (!ok) error = `Slack said ${r.status}: ${(await r.text()).slice(0, 120)}`;
  } catch (e) { error = `Couldn't reach Slack: ${(e as Error).message}`; }
  if (!ok) console.error('[slack]', error);
  await logSend({ tag: 'slack', to: 'Slack channel', subject: title, ok, error }).catch(() => null);
  return ok;
}
