import { PageHero } from '@/components/PageHero';
import { CookieSettingsLink } from '@/components/CookieConsent';
import { COOKIE_LIST } from '@/lib/consent';

export const metadata = { title: 'Cookies — The Events Guy' };

export default function Cookies() {
  return (
    <>
      <PageHero eyebrow="Cookies" scene="containers" title="How we use cookies"
        intro="Cookies are small files a website stores in your browser. We keep them to the few the site needs, and ask before setting anything else." />
      <div className="wrap section prose">
        <h2>The cookies we set</h2>
        <div className="tier-wrap" tabIndex={0} role="region" aria-label="Cookies we use (table, scrolls sideways)">
          <table className="tiers cookie-table">
            <thead><tr><th scope="col">Cookie</th><th scope="col">Type</th><th scope="col">What it does</th><th scope="col">How long</th><th scope="col">Set by</th></tr></thead>
            <tbody>{COOKIE_LIST.map(c => (
              <tr key={c.name}><th scope="row"><code>{c.name}</code></th><td>{c.group}</td><td>{c.purpose}</td><td>{c.lasts}</td><td>{c.by}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <h2>Strictly necessary cookies</h2>
        <p>These keep your subscription working and protect our forms from spam, so they don’t need your consent. We don’t use them to track you or for advertising. Our forms are checked for bots by Vercel BotID, which runs invisibly in your browser and sets no cookies of ours.</p>
        <h2>Analytics and marketing</h2>
        <p>We count visits with Vercel Web Analytics, which uses no cookies and stores nothing on your device. It works out unique visitors from a code made from each request that resets every day, so you can’t be followed from one day to the next or across other websites. It records the page (without anything after a “?” in the address), where you came from, your country, and your browser and device type. We don’t send it account, sign-in or admin pages.</p>
        <p>We don’t use any marketing or advertising cookies. If we add any, they will stay off until you accept them, and this page will list each one.</p>
        <h2>Changing your mind</h2>
        <p>You can change your choices at any time: <CookieSettingsLink />. You can also clear cookies in your browser settings.</p>
      </div>
    </>
  );
}
