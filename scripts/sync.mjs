#!/usr/bin/env node
// Monthly refresh: pulls the sheet's tabs and writes data/events.json.
//
//   npm run sync -- path/to/multi-tab-export      a "## Sheet name:" export holding every tab
//   npm run sync                                   download the master sheet (GitHub Action, daily)
//
// Set SHEET_ID (the long id in the sheet's link, or the whole link) and the tabs are found by name.
// The sheet must be shared "Anyone with the link: Viewer" so the Action can read it without signing in.
// Older setup still works: one CSV link per tab in SHEET_CSV_URL, SHEET_CSV_URL_EUROPE, …
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { buildDataset } from './tagging.mjs';

// The Americas and rest-of-world tabs are left out for now.
const TABS = [
  { tab: 'UK & Ireland', kind: 'events', area: 'UK & Ireland', env: 'SHEET_CSV_URL', key: 'Event' },
  { tab: 'Rest of Europe', kind: 'events', area: 'Europe', env: 'SHEET_CSV_URL_EUROPE', key: 'Event' },
  { tab: 'Awards', kind: 'awards', env: 'SHEET_CSV_URL_AWARDS', key: 'Awards' },
  { tab: 'Webinars & Podcasts', kind: 'media', env: 'SHEET_CSV_URL_MEDIA', key: 'Name' },
  { tab: 'Speakers', kind: 'speakers', env: 'SHEET_CSV_URL_SPEAKERS', key: 'Name', optional: true },
];

const GS = process.env.SHEET_BASE || 'https://docs.google.com'; // override for tests only
const input = process.argv[2];
const csv = text => parse(text, { columns: true, skip_empty_lines: true, relax_column_count: true, bom: true });

async function download(url, tab, html = false) {
  const res = await fetch(url, { redirect: 'manual' }).then(r => (r.status >= 300 && r.status < 400 && !/accounts\.google\.com/.test(r.headers.get('location') ?? '') ? fetch(r.headers.get('location'), { redirect: 'follow' }) : r));
  if (res.status >= 300 && res.status < 400) throw new Error(`Google asked for a sign-in instead of giving "${tab}". Share the sheet "Anyone with the link: Viewer".`);
  if (!res.ok) throw new Error(`Could not download "${tab}" (${res.status}). Is the sheet shared "Anyone with the link: Viewer"?`);
  const text = await res.text();
  if (/accounts\.google\.com|ServiceLogin/.test(res.url) || (!html && /^\s*<!doctype html/i.test(text))) throw new Error(`Google asked for a sign-in instead of giving "${tab}". Share the sheet "Anyone with the link: Viewer".`);
  return text;
}

/** Tab names arrive HTML- or JS-escaped (\\x26 or &amp; for "&"). */
const unescapeName = s => s
  .replace(/\\x([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').trim();

/** The sheet's tabs and their ids, read from its public HTML view (needs link sharing). */
async function sheetTabs(id) {
  const html = await download(`${GS}/spreadsheets/d/${id}/htmlview`, 'tab list', true);
  const tabs = [...html.matchAll(/id="sheet-button-(\d+)"[^>]*>(?:<[^>]+>)*([^<]+)</g)].map(m => ({ gid: m[1], name: unescapeName(m[2]) }));
  if (!tabs.length) {
    const alt = [...html.matchAll(/\{name:\s*"([^"]+)"[^}]*?gid:\s*"?(\d+)/g)].map(m => ({ name: unescapeName(m[1]), gid: m[2] }));
    if (alt.length) return alt;
    throw new Error('Could not read the list of tabs. Is the sheet shared "Anyone with the link: Viewer"?');
  }
  return tabs;
}

async function loadTabs() {
  const out = {};
  if (input) {
    const text = await readFile(input, 'utf8');
    if (!text.includes('## Sheet name:')) throw new Error('Expected a multi-tab export with "## Sheet name:" headers.');
    const parts = text.split(/^## Sheet name:\s*/m);
    for (const t of TABS) {
      const hit = parts.find(p => p.split('\n')[0].trim() === t.tab);
      if (!hit) { if (!t.optional) console.warn(`! Tab "${t.tab}" not found — skipped`); continue; }
      out[t.tab] = csv(hit.split('\n').slice(1).join('\n'));
    }
    return { out, source: 'file' };
  }
  const id = (process.env.SHEET_ID || '').match(/[-\w]{25,}/)?.[0];
  if (id) {
    const tabs = await sheetTabs(id);
    console.log('  Tabs in the sheet:', tabs.map(t => t.name).join(' | '));
    const norm = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
    for (const t of TABS) {
      const hit = tabs.find(x => norm(x.name) === norm(t.tab)) ?? tabs.find(x => norm(x.name).startsWith(norm(t.tab)));
      if (!hit) { if (!t.optional) throw new Error(`The sheet has no "${t.tab}" tab (found: ${tabs.map(x => x.name).join(', ')}). Rename the tab or update TABS in scripts/sync.mjs.`); continue; }
      out[t.tab] = csv(await download(`${GS}/spreadsheets/d/${id}/export?format=csv&gid=${hit.gid}`, t.tab));
    }
    return { out, source: 'google-sheet' };
  }
  for (const t of TABS) {
    const url = process.env[t.env];
    if (!url) { if (!t.optional) console.warn(`! ${t.env} not set — "${t.tab}" skipped`); continue; }
    out[t.tab] = csv(await download(url, t.tab));
  }
  if (!Object.keys(out).length) throw new Error('No sheet to read. Add the SHEET_ID secret in GitHub (Settings → Secrets and variables → Actions), or give a file path.');
  return { out, source: 'google-sheet' };
}

const { out, source } = await loadTabs();
for (const t of TABS) {
  const rows = out[t.tab];
  if (rows && rows.length && !(t.key in rows[0])) throw new Error(`"${t.tab}" has no "${t.key}" column — has the sheet layout changed?`);
}

const data = buildDataset({
  events: TABS.filter(t => t.kind === 'events' && out[t.tab]).map(t => ({ rows: out[t.tab], area: t.area })),
  awards: out['Awards'] || [],
  media: out['Webinars & Podcasts'] || [],
  speakers: out['Speakers'] || [],
}, { source, tabs: TABS.filter(t => out[t.tab]).map(t => t.tab) });

await mkdir(new URL('../data/', import.meta.url), { recursive: true });

// What's new since the last refresh, for the "new events" email (app/api/cron/digest).
// The first run has nothing to compare with, so it records no additions.
let previous = null;
try { previous = JSON.parse(await readFile(new URL('../data/events.json', import.meta.url), 'utf8')); } catch {}
// Safety stop: a half-empty sheet (a tab cleared or renamed by mistake) must not wipe the guide.
if (previous?.events?.length > 100 && data.events.length < previous.events.length * 0.5 && !process.env.SYNC_ALLOW_DROP)
  throw new Error(`Stopped: the sheet gives ${data.events.length} listings, down from ${previous.events.length}. Nothing was changed. If that's intended, run the sync once with SYNC_ALLOW_DROP=1.`);
const before = new Set((previous?.events ?? []).map(e => e.id));
const added = previous ? data.events.filter(e => !before.has(e.id)).map(e => e.id) : [];
await writeFile(new URL('../data/events.json', import.meta.url), JSON.stringify(data, null, 1));
await writeFile(new URL('../data/changes.json', import.meta.url), JSON.stringify({ generatedAt: data.generatedAt, added }, null, 1));
console.log(`  New since last refresh: ${added.length}`);

// Report: what to tidy in the sheet next month.
const count = k => data.events.reduce((m, e) => ((m[e[k]] = (m[e[k]] || 0) + 1), m), {});
const noTopic = data.events.filter(e => !e.topics.length);
console.log(`✓ ${data.events.length} events and awards, ${data.media.length} webinars & podcasts → data/events.json`);
console.log('  Tabs:   ', data.tabs.join(', '));
console.log('  Areas:  ', count('area'));
console.log('  Formats:', count('format'));
console.log('  Regions:', count('region'));
console.log('  Prices: ', count('priceTag'));
console.log(`  Awards: ${data.stats.awardsMergedFromEventTabs} merged with their event-tab twin, ${data.stats.awardsSkippedOutOfScope} skipped (US / APAC / MENA)`);
console.log(`  ${data.events.filter(e => !e.months.length).length} with no date yet (shown under "Dates TBC")`);
console.log(`  ${noTopic.length} with no topic tag — add a "Tags" column to the sheet to set them by hand`);
const tbc = data.events.filter(e => e.region === 'Location TBC' && e.area === 'Europe').map(e => e.city);
if (tbc.length) console.log('  Europe locations not recognised:', [...new Set(tbc)].join(' | '));
console.log(`  Speakers: ${data.speakers.length}${out['Speakers'] ? '' : ' (no Speakers tab yet — see data/speakers-template.csv)'}`);
if (data.stats.speakersUnmatched.length) console.log('  Speaker events not found (check the event name matches the sheet):', data.stats.speakersUnmatched.join(' | '));
if (data.stats.speakersBadLinkedIn.length) console.log('  LinkedIn links dropped (need https://www.linkedin.com/in/…):', data.stats.speakersBadLinkedIn.join(', '));
