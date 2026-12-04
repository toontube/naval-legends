// RSS 2.0 for /rss.xml: a second way back to the site besides email.

export interface RssItem { title: string; link: string; description: string; date: Date }

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function rssXml(feed: { title: string; link: string; description: string; items: RssItem[] }): string {
  const items = feed.items.map((i) => [
    '<item>',
    `<title>${esc(i.title)}</title>`,
    `<link>${esc(i.link)}</link>`,
    `<guid isPermaLink="true">${esc(i.link)}</guid>`,
    `<description>${esc(i.description)}</description>`,
    `<pubDate>${i.date.toUTCString()}</pubDate>`,
    '</item>',
  ].join(''));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0"><channel>',
    `<title>${esc(feed.title)}</title><link>${esc(feed.link)}</link><description>${esc(feed.description)}</description><language>en</language>`,
    ...items,
    '</channel></rss>',
  ].join('\n');
}
