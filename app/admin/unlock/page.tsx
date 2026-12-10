import { redirect } from 'next/navigation';
import { sessionUser, ADMIN_UNLOCK_HOURS } from '@/lib/users';
import { can } from '@/lib/permissions';
import { safePath } from '@/lib/store';
import { sendAdminCode, verifyAdminCode } from '../security-actions';

export const metadata = { title: 'Confirm it’s you — Admin', robots: { index: false } };

const ERR: Record<string, string> = {
  wrong: 'That code isn’t right.', expired: 'That code has expired, or none was sent. Send a new one.',
  toomany: 'Too many tries. Wait a little, then send a new code.',
};

export default async function Unlock({ searchParams }: { searchParams: Promise<{ next?: string; sent?: string; err?: string; left?: string }> }) {
  const sp = await searchParams;
  const next0 = safePath(sp.next, '/admin'), next = next0.startsWith('/admin') && !next0.startsWith('/admin/unlock') ? next0 : '/admin';
  const u = await sessionUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!u.adminLocked) redirect(can(u, 'reporting.view') ? next : '/account');
  const masked = u.email.replace(/^(.)[^@]*(@.).*$/, '$1•••$2…');
  return (
    <div className="wrap section unlock">
      <h1 className="page-title">Confirm it’s you</h1>
      <p className="lede">For extra security, Admin asks for a fresh code every {ADMIN_UNLOCK_HOURS} hours, even when you’re signed in.</p>
      {sp.err && <p className="note banner error" role="alert">{ERR[sp.err] ?? 'Something went wrong. Try again.'}{sp.err === 'wrong' && sp.left ? ` ${sp.left} ${sp.left === '1' ? 'try' : 'tries'} left.` : ''}</p>}
      {sp.sent ? (
        <section className="acc-card">
          <h2>Enter the code</h2>
          <p>We’ve emailed a 6-digit code to {masked}. It works for 10 minutes.</p>
          <form action={verifyAdminCode} className="pform unlock-form">
            <input type="hidden" name="next" value={next} />
            <label htmlFor="admin-code">Code</label>
            <input id="admin-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus placeholder="123 456" />
            <button className="btn btn-primary" type="submit">Open Admin</button>
          </form>
          <form action={sendAdminCode} className="unlock-resend"><input type="hidden" name="next" value={next} /><button className="btn btn-ghost btn-sm" type="submit">Send me a new code</button></form>
        </section>
      ) : (
        <section className="acc-card">
          <h2>Get a code</h2>
          <p>We’ll email a 6-digit code to {masked}.</p>
          <form action={sendAdminCode}><input type="hidden" name="next" value={next} /><button className="btn btn-primary" type="submit">Email me a code</button></form>
        </section>
      )}
    </div>
  );
}
