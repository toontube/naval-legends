import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rssXml } from '../src/lib/rss.ts';

const feed = rssXml({
  title: 'Bravo Zulu', link: 'https://brvzulu.com/', description: 'Daily naval history',
  items: [{ title: 'Ships & <guns>', link: 'https://brvzulu.com/stories/a/', description: 'He said "go"', date: new Date('2026-12-01T00:00:00Z') }],
});

test('the feed is RSS 2.0 with one item per story', () => {
  assert.match(feed, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0"/);
  assert.equal(feed.match(/<item>/g)?.length, 1);
  assert.match(feed, /<guid isPermaLink="true">https:\/\/brvzulu.com\/stories\/a\/<\/guid>/);
  assert.match(feed, /<pubDate>Tue, 01 Dec 2026 00:00:00 GMT<\/pubDate>/);
});

test('text is XML-escaped', () => {
  assert.match(feed, /<title>Ships &amp; &lt;guns&gt;<\/title>/);
  assert.match(feed, /<description>He said &quot;go&quot;<\/description>/);
  assert.doesNotMatch(feed, /<guns>/);
});
