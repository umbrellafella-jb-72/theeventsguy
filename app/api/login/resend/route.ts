import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { siteUrl } from '@/lib/stripe';
import { clientIp, storeReady, tooMany } from '@/lib/store';
import { PENDING, emailSignIn, pendingEmail, pendingFor } from '@/lib/signin';

// "Send me a new code" on the waiting page: emails a fresh code and button to the address this
// browser asked for. Earlier codes from the last 30 minutes keep working too.
export async function POST(req: Request) {
  const base = siteUrl(req);
  const email = pendingEmail((await cookies()).get(PENDING)?.value);
  if (!email || !storeReady()) return NextResponse.redirect(`${base}/login?expired=1`, 303);
  if (await tooMany(`login:ip:${clientIp(req)}`, 20, 900) || await tooMany(`login:email:${email}`, 5, 900))
    return NextResponse.redirect(`${base}/login?sent=1&code=slow`, 303);
  const p = await pendingFor(email);
  const { sent, cookie } = await emailSignIn(base, email, { next: p?.next ?? '/', news: Boolean(p?.news), name: p?.name ?? null });
  const res = NextResponse.redirect(`${base}/login?sent=1&${sent ? 'resent=1' : 'failed=1'}`, 303);
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
