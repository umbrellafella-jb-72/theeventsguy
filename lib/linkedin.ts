// Best-effort read of a public LinkedIn profile: the same public preview a chat app shows when a
// profile link is pasted (page title, description and photo, plus any schema.org Person data).
// LinkedIn often refuses automated requests, so callers must treat every field as optional and let
// an admin fill in or correct the rest. Nothing here signs in to LinkedIn or follows other links.

export type LinkedInPreview = {
  ok: boolean;            // got a profile page back with something useful on it
  reason?: string;        // why not, in plain words, when !ok
  name?: string; headline?: string; company?: string; location?: string; about?: string;
  photo?: string;         // https://media.licdn.com/… (profile photos only, never LinkedIn's default image)
};

/** https://www.linkedin.com/in/<handle>/ for any personal profile link, else null. */
export function normaliseLinkedIn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`); } catch { return null; }
  if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/in\/([A-Za-z0-9_%.-]{2,100})\/?/);
  return m ? `https://www.linkedin.com/in/${m[1]}/` : null;
}

const decode = (s: string) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

function meta(html: string, key: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  const v = tag?.match(/content=["']([^"']*)["']/i)?.[1];
  return v ? decode(v) : undefined;
}

const isPhoto = (u: string | undefined) => !!u && /^https:\/\/media\.licdn\.com\/dms\/image\//i.test(u) && !/ghost|default|company-logo/i.test(u);
// Text from LinkedIn's own pages (sign-up wall, marketing blurbs), never a person's details.
const BOILER = /view .{0,80}profile on linkedin|join linkedin|sign in|sign up|linkedin is the world|professional community of|million\+? members|manage your professional identity|build and engage with your professional network|access knowledge, insights/i;
/** True for text that came from LinkedIn's own pages rather than the person. */
export const isLinkedInNoise = (t: string | null | undefined) => !!t && (BOILER.test(t) || /^(sign up|sign in|log in|join now)\s*\|?\s*(linkedin)?$/i.test(t.trim()));
const WALL_TITLE = /^(linkedin|sign in|sign up|log in|join|security verification|authwall)\b|^\s*\|?\s*linkedin\s*$/i;

/** A sign-in / sign-up wall or other non-profile page. */
export function isWall(html: string): boolean {
  const ogUrl = meta(html, 'og:url') ?? '';
  const title = meta(html, 'og:title') ?? decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  return /authwall|\/login|\/signup|checkpoint/i.test(ogUrl) || WALL_TITLE.test(title.replace(/\s*\|\s*LinkedIn\s*$/i, '').trim() || 'linkedin')
    || /<form[^>]+(join-form|login-form)/i.test(html) && !/"@type"\s*:\s*"Person"/.test(html);
}

const clean = (s: string | undefined, max: number) => {
  if (!s) return undefined;
  const t = decode(s).replace(/\s*(…|\.\.\.)\s*(see more)?$/i, '').replace(/\s*View .{0,80}profile on LinkedIn.*$/i, '').trim();
  if (!t || BOILER.test(t)) return undefined;
  return t.slice(0, max);
};

/** Pull what we can out of a profile page's HTML. Exported for tests. */
export function parseLinkedInHtml(html: string): LinkedInPreview {
  if (isWall(html)) return { ok: false, reason: 'LinkedIn showed its sign-in page instead of the profile, so nothing was filled in' };
  const out: LinkedInPreview = { ok: false };
  // 1. schema.org Person, when LinkedIn includes it (the most reliable source).
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1]);
      const nodes: Record<string, unknown>[] = Array.isArray(j) ? j : Array.isArray(j?.['@graph']) ? j['@graph'] : [j];
      const p = nodes.find(n => n && n['@type'] === 'Person') as Record<string, any> | undefined;
      if (!p) continue;
      out.name ??= clean(typeof p.name === 'string' ? p.name : undefined, 80);
      const job = Array.isArray(p.jobTitle) ? p.jobTitle.find((x: unknown) => typeof x === 'string' && x.trim()) : p.jobTitle;
      out.headline ??= clean(typeof job === 'string' ? job : undefined, 120);
      // Current employer = a worksFor entry with no end date (LinkedIn lists past jobs too).
      const works: any[] = Array.isArray(p.worksFor) ? p.worksFor : p.worksFor ? [p.worksFor] : [];
      const current = works.find(w => w?.name && !w?.member?.endDate) ?? null;
      out.company ??= clean(current?.name ? String(current.name) : undefined, 120);
      const loc = p.address?.addressLocality ?? (typeof p.address === 'string' ? p.address : undefined);
      out.location ??= clean(typeof loc === 'string' ? loc : undefined, 80);
      out.about ??= clean(typeof p.description === 'string' ? p.description : undefined, 1200);
      const img = typeof p.image === 'string' ? p.image : p.image?.contentUrl ?? p.image?.url;
      if (!out.photo && isPhoto(img)) out.photo = img;
    } catch { /* not JSON we understand */ }
  }
  // 2. Preview tags. LinkedIn's public title is "Name - Company | LinkedIn" (older pages:
  //    "Name - Headline - Company | LinkedIn"); the description is
  //    "<headline or summary> · Experience: X · Education: Y · Location: Z · 500+ connections …".
  const title = meta(html, 'og:title') ?? meta(html, 'twitter:title') ?? decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  if (title) {
    const parts = title.replace(/\s*\|\s*LinkedIn\s*$/i, '').split(/\s+[-–—]\s+/).map(x => x.trim()).filter(Boolean);
    out.name ??= clean(parts[0], 80);
    if (parts.length >= 3) { out.headline ??= clean(parts[1], 120); out.company ??= clean(parts.slice(2).join(' – '), 120); }
    else if (parts.length === 2) out.company ??= clean(parts[1], 120);
  }
  const desc = meta(html, 'og:description') ?? meta(html, 'description');
  if (desc) {
    const segs = decode(desc).split(/\s+·\s+/);
    const field = (label: string) => segs.find(x => x.startsWith(label + ':'))?.slice(label.length + 1).trim();
    out.company ??= clean(field('Experience'), 120);
    out.location ??= clean(field('Location')?.replace(/\.?\s*\d+\+?\s*connections.*$/i, ''), 80);
    const lead = segs[0] && !/^(Experience|Education|Location):/.test(segs[0]) && !/connections on LinkedIn/i.test(segs[0]) ? clean(segs[0], 1200) : undefined;
    if (lead) {
      if (lead.length <= 120 && !out.headline) out.headline = lead;
      else if (lead.length > 120 && !out.about) out.about = lead;
    }
  }
  const img = meta(html, 'og:image') ?? meta(html, 'twitter:image');
  if (!out.photo && isPhoto(img)) out.photo = img;
  // A headline that just repeats the company adds nothing.
  if (out.headline && out.company && out.headline.toLowerCase() === out.company.toLowerCase()) delete out.headline;
  out.ok = Boolean(out.name);
  if (!out.ok) return { ok: false, reason: 'LinkedIn didn’t share the profile' };
  return out;
}

/** Fetch a profile's public preview. Never throws. */
export async function fetchLinkedIn(url: string): Promise<LinkedInPreview> {
  const clean = normaliseLinkedIn(url);
  if (!clean) return { ok: false, reason: 'That isn’t a LinkedIn profile link (it should look like linkedin.com/in/name)' };
  try {
    const res = await fetch(clean, {
      redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; TheEventsGuy-LinkPreview/1.0; +https://theeventsguy.co.uk)',
        Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-GB,en;q=0.9',
      },
    });
    if (!res.ok) return { ok: false, reason: res.status === 999 || res.status === 429 ? 'LinkedIn refused the request (it limits automated lookups)' : `LinkedIn answered ${res.status}` };
    if (!/(^|\.)linkedin\.com$/i.test(new URL(res.url).hostname) || /\/authwall|\/login|\/signup/i.test(res.url)) return { ok: false, reason: 'LinkedIn asked for a sign-in instead of showing the profile' };
    const html = (await res.text()).slice(0, 2_000_000);
    return parseLinkedInHtml(html);
  } catch (e) {
    return { ok: false, reason: (e as Error)?.name === 'TimeoutError' ? 'LinkedIn took too long to answer' : 'Couldn’t reach LinkedIn' };
  }
}
