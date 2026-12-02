import type { MetadataRoute } from 'next';
import { events, generatedAt, openToAll } from '@/lib/data';

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://theeventsguy.co.uk').replace(/\/$/, '');

// Only pages anyone can open: this month's and featured events (other months need an account).
export const revalidate = 3600;
export default function sitemap(): MetadataRoute.Sitemap {
  const at = new Date(generatedAt);
  const pages = ['', '/guide', '/awards', '/speakers', '/listen', '/services', '/sponsors', '/terms', '/privacy', '/data-processing', '/charity-payments', '/cookies'].map(p => ({ url: `${SITE}${p}`, lastModified: at, changeFrequency: 'weekly' as const, priority: p ? 0.7 : 1 }));
  return [...pages, ...events.filter(e => openToAll(e)).map(e => ({ url: `${SITE}/events/${e.id}`, lastModified: at, changeFrequency: 'monthly' as const, priority: e.featured ? 0.8 : 0.5 }))];
}
