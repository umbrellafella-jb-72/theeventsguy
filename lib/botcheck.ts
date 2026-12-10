// Vercel BotID (Basic): an invisible check that a form was sent by a real browser, not a script.
// The browser side is set up in instrumentation-client.ts for the routes it protects; the forms send
// in the background (components/forms/ProtectedForm.tsx) so BotID can add its check to the request.
import { checkBotId } from 'botid/server';

export async function botCheck(): Promise<{ ok: boolean; reason?: string }> {
  if (!process.env.VERCEL) return { ok: true }; // only Vercel can run the check (local builds and tests)
  try {
    const v = await checkBotId();
    return v.isBot ? { ok: false, reason: 'Vercel BotID flagged an automated request' } : { ok: true };
  } catch (e) {
    // Never block real people because the check itself failed: the honeypot and rate limits still apply.
    console.error('[botid]', e);
    return { ok: true };
  }
}
