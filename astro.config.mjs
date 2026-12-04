// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import { readdirSync, readFileSync } from 'node:fs';

// lastmod for story URLs, from each story's frontmatter (updated, else date).
const storyDates = Object.fromEntries(
  readdirSync('./src/content/stories').filter((f) => f.endsWith('.md')).map((f) => {
    const fm = readFileSync(`./src/content/stories/${f}`, 'utf8').split('---')[1];
    const get = (k) => fm.match(new RegExp(`^${k}:\\s*(\\S+)`, 'm'))?.[1];
    return [get('slug'), get('updated') ?? get('date')];
  }),
);

// https://astro.build/config
export default defineConfig({
  site: 'https://brvzulu.com',
  trailingSlash: 'always',
  // Static by default; only the home page renders per request so the Daily card is today's (see src/pages/index.astro).
  adapter: vercel(),
  integrations: [react(), sitemap({
    // Card game pages stay out of the sitemap until Drachinifel approves them.
    filter: (page) => !page.includes('/tin-cans-and-titans/'),
    serialize(item) {
      const slug = item.url.match(/\/stories\/([^/]+)\/$/)?.[1];
      if (slug && storyDates[slug]) item.lastmod = new Date(storyDates[slug]).toISOString();
      return item;
    },
  })],
});
