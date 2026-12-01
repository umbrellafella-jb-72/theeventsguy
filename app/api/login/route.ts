import { NextResponse } from 'next/server';
import { normEmail, validEmail } from '@/lib/users';
import { clientIp, safePath, storeReady, tooMany } from '@/lib/store';
import { siteUrl } from '@/lib/stripe';
import { emailSignIn } from '@/lib/signin';

// One login for everyone: we email a 30-minute, single-use sign-in link plus a 6-digit code. The link
// signs in whichever device opens it; the code is typed on the device that asked (so you can read
// the email on your phone and sign in on your laptop). The account is created
// when the link is used, so mistyped addresses never become accounts. Same reply either way.
// Rate limits stop the form being used to flood someone's inbox: 5 links per address and
// 20 per IP address in any 15 minutes.
export async function POST(req: Request) {
  const base = siteUrl(req);
  const f = await req.formData();
  const email = normEmail(String(f.get('email') || ''));
  const next = safePath(String(f.get('next') || ''));
  if (!storeReady()) return NextResponse.redirect(`${base}/login?off=1`, 303);
  if (!validEmail(email)) return NextResponse.redirect(`${base}/login?bad=1`, 303);
  if (await tooMany(`login:ip:${clientIp(req)}`, 20, 900) || await tooMany(`login:email:${email}`, 5, 900))
    return NextResponse.redirect(`${base}/login?slow=1`, 303);
  // Ticking the roundup box only counts once they click the emailed link (confirmed opt-in).
  const news = f.get('marketing') === 'yes' ? '&news=1' : '';
  const name = String(f.get('name') || '').trim().slice(0, 80) || null;
  const { sent, cookie } = await emailSignIn(base, email, { next, news: Boolean(news), name });
  // In production, say so if it didn't go (the reason is in Admin → Emails & forms).
  if (!sent && process.env.NODE_ENV === 'production') return NextResponse.redirect(`${base}/login?failed=1&next=${encodeURIComponent(next)}`, 303);
  const res = NextResponse.redirect(`${base}/login?sent=1${f.get('mode') === 'join' ? '&mode=join' : ''}`, 303);
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
