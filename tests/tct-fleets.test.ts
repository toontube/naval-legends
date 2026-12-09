import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildFleets } from '../src/lib/tct/fleets.ts';
import { parseSpecials } from '../src/lib/tct/specials.ts';
const specials = parseSpecials(JSON.parse(fs.readFileSync('src/data/cards/special-cards.json', 'utf8')));

const read = (n: string) => JSON.parse(fs.readFileSync(`src/data/cards/factions/${n}.json`, 'utf8'));
const usn = read('usn'), ijn = read('ijn');
// A stand-in British sheet: the USN rows relabelled, enough to prove a new navy needs no code change.
const rn = { ...usn, navy: 'rn', ships: usn.ships.map((s: any) => ({ ...s, navy: 'rn', deck: 'uk' })) };
const km = { ...ijn, navy: 'km', ships: ijn.ships.map((s: any) => ({ ...s, navy: 'km', deck: 'de' })) };

test('today: starter pair plus US Navy against Japan', () => {
  const { fleets } = buildFleets([usn, ijn]);
  assert.deepEqual(fleets.map((f) => [f.id, f.vs]), [['starter-allied', 'starter-axis'], ['starter-axis', 'starter-allied'], ['us', 'jp'], ['jp', 'us']]);
});

test('a British sheet alone does not offer a deck with no opponent yet', () => {
  const { fleets } = buildFleets([usn, ijn, rn]);
  assert.ok(!fleets.some((f) => f.id === 'uk'));
});

test('British and German sheets appear as a pair with no code change', () => {
  const { fleets, defs } = buildFleets([usn, ijn, rn, km]);
  const uk = fleets.find((f) => f.id === 'uk')!, de = fleets.find((f) => f.id === 'de')!;
  assert.equal(uk.vs, 'de'); assert.equal(de.vs, 'uk');
  assert.equal(uk.fac, 'Allied'); assert.equal(de.fac, 'Axis');
  const ids = new Set(defs.map((d) => d.id));
  assert.ok([...uk.cards, ...de.cards].every((id) => ids.has(id)));
  assert.equal(ids.size, defs.length, 'card ids are unique across navies');
});

test('each faction deck gets its wired special cards: US Navy 60 ships + 4 Liberty Ship + 2 Victory Ship', () => {
  const { fleets } = buildFleets([usn, ijn], specials);
  const us = fleets.find((f) => f.id === 'us')!.cards, jp = fleets.find((f) => f.id === 'jp')!.cards;
  assert.equal(us.length, 66);
  assert.equal(us.filter((id) => id === 'sp-us-liberty-ship').length, 4);
  assert.equal(jp.length, 62); // 60 ships + 2 Blockade Runner
});
