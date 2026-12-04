import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { rssXml } from '../lib/rss';

// Newest 50 stories.
export const GET: APIRoute = async () => {
  const stories = (await getCollection('stories')).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf()).slice(0, 50);
  const xml = rssXml({
    title: 'Bravo Zulu',
    link: 'https://brvzulu.com/',
    description: 'True naval history stories about the world\'s warships.',
    items: stories.map((s) => ({ title: s.data.title, link: `https://brvzulu.com/stories/${s.data.slug}/`, description: s.data.summary, date: s.data.date })),
  });
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
