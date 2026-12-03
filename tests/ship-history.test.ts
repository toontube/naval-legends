// Ship service records (card backs). Every ship has one, every claim set carries a fetched source,
// story links point at real stories, and copy follows house rules (no em-dashes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ships = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')) as { id: string }[];
const history = JSON.parse(fs.readFileSync('src/data/cards/ship-history.json', 'utf8')) as Record<string, any>;
const SOURCE_HOSTS = /^(https:\/\/(en\.wikipedia\.org|www\.navsource\.org|www\.history\.navy\.mil|www\.iwm\.org\.uk|www\.kbismarck\.com|www\.naval-history\.net)|http:\/\/www\.combinedfleet\.com)\//;
const DATE = /^(\d{1,2} )?((January|February|March|April|May|June|July|August|September|October|November|December) )?\d{4}$/;

test('every ship has a service record and nothing else does', () => {
  assert.deepEqual(Object.keys(history).sort(), ships.map((s) => s.id).sort());
});

for (const s of ships) {
  test(`${s.id}: record is complete and sourced`, () => {
    const h = history[s.id];
    // A date two sources disagree on is left out, never guessed; whatever is shown must be a date.
    for (const k of ['laidDown', 'launched', 'commissioned']) if (k in h) assert.match(h[k], DATE, `${k}`);
    assert.match(h.fate.date, DATE);
    assert.ok(h.fate.how.length > 3 && h.fate.how.length <= 60);
    const words = h.story.split(/\s+/).length;
    assert.ok(words >= 20 && words <= 70, `story is ${words} words`);
    assert.ok(h.facts.length >= 3 && h.facts.length <= 4);
    for (const f of h.facts) assert.ok(f.length <= 90, f);
    // Grid teaser: one dramatic line, drawn only from the facts above.
    assert.equal(typeof h.teaser, 'string', 'teaser');
    const tw = h.teaser.trim().split(/\s+/).length;
    assert.ok(tw >= 3 && tw <= 12, `teaser is ${tw} words`);
    assert.ok(h.sources.length >= 2, 'two sources');
    for (const src of h.sources) assert.match(src.url, SOURCE_HOSTS);
    assert.ok(!JSON.stringify(h).includes('—'), 'no em-dashes');
  });
  test(`${s.id}: story link points at a real story`, () => {
    const slug = history[s.id].storySlug;
    if (slug) assert.ok(fs.existsSync(`src/content/stories/${slug}.md`), slug);
  });
}
