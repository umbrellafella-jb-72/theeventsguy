import Link from 'next/link';
import { PageHero } from '@/components/PageHero';
import { currentMonthKey, monthLabel } from '@/lib/data';
import { publicEmail } from '@/lib/alerts';

export const metadata = { title: 'Page not found — The Events Guy', robots: { index: false, follow: true } };

const LINKS: { href: string; title: string; text: string }[] = [
  { href: '/guide', title: 'The guide', text: 'Ecommerce events across the UK and Europe, month by month.' },
  { href: '/awards', title: 'Awards', text: 'Industry awards and their entry deadlines.' },
  { href: '/awards/finder', title: 'Awards finder', text: 'Answer a few questions to find the awards worth entering.' },
  { href: '/listen', title: 'Podcasts', text: 'Ecommerce shows worth your commute.' },
  { href: '/speakers', title: 'Speakers', text: 'Speakers from the events in the guide.' },
  { href: '/services', title: 'Services', text: 'Help with events, awards and speaking.' },
];

export default function NotFound() {
  const month = monthLabel(currentMonthKey());
  return (
    <>
      <PageHero eyebrow="Error 404" title="This page has sailed" scene="bridge"
        intro="The address may be mistyped, or the page has moved or been taken down. Events that have finished or been cancelled also drop out of the guide.">
        <Link className="btn btn-primary" href="/guide">See {month} in the guide</Link>
        <Link className="btn btn-secondary" href="/">Go to the homepage</Link>
      </PageHero>

      <div className="wrap nf-body">
        <section className="nf-search" aria-labelledby="nf-search-h">
          <h2 id="nf-search-h">Looking for an event?</h2>
          <form action="/guide" method="get" role="search" className="nf-search-form">
            <label htmlFor="nf-q">Search the guide by event, organiser or city</label>
            <div className="nf-search-row">
              <input id="nf-q" name="q" type="search" placeholder="e.g. Retail Expo, London" autoComplete="off" />
              <button className="btn btn-primary" type="submit">Search</button>
            </div>
          </form>
        </section>

        <section aria-labelledby="nf-links-h">
          <h2 id="nf-links-h">Or head to</h2>
          <ul className="nf-links">
            {LINKS.map(l => (
              <li key={l.href}><Link href={l.href}><b>{l.title}</b><span>{l.text}</span></Link></li>
            ))}
          </ul>
        </section>

        <p className="muted nf-report">Followed a link on our site to get here? Tell us at <a href={`mailto:${publicEmail()}?subject=${encodeURIComponent('Broken link on The Events Guy')}`}>{publicEmail()}</a> and we’ll fix it.</p>
      </div>
    </>
  );
}
