import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { add, parse, encode, cost, setPick, toText, specialId, FLAG_NATION, SHIP_COPIES, type Entry } from '../src/lib/fleet.ts';
const ships = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8'));
const specials = JSON.parse(fs.readFileSync('src/data/cards/special-cards.json', 'utf8'));
const cat: Entry[] = [
  ...ships.map((s: any) => ({ id: s.id, kind: 'ship', name: s.name, nation: FLAG_NATION[s.flag], cost: s.cost, max: SHIP_COPIES, text: '' })),
  ...specials.map((c: any) => ({ id: specialId(c.nation, c.name), kind: 'special', name: c.name, nation: c.nation, cost: null, max: c.qty, text: c.text })),
];
test('special ids are unique', () => assert.equal(new Set(cat.map((e) => e.id)).size, cat.length));
test('qty limit holds', () => {
  let f = { pick: 'USA' as const, counts: {} };
  for (let i = 0; i < 5; i++) f = add(cat, f, 'usa-cxam-radar');
  assert.equal(f.counts['usa-cxam-radar'], 2);
});
test('other side cards are refused', () => assert.deepEqual(add(cat, { pick: 'Allied', counts: {} }, 'bismarck').counts, {}));
test('universal cards work for any side', () => assert.equal(add(cat, { pick: 'Japan', counts: {} }, 'universal-smokescreen').counts['universal-smokescreen'], 1));
test('cost sums ships only', () => {
  let f = { pick: 'Allied' as const, counts: {} };
  for (const id of ['uss-iowa', 'hms-belfast', 'uss-fletcher', 'usa-liberty-ship']) f = add(cat, f, id);
  assert.equal(cost(cat, f), 16);
});
test('share link round-trips and clamps bad input', () => {
  const f = add(cat, add(cat, { pick: 'Axis', counts: {} }, 'yamato'), 'germany-u-47');
  assert.deepEqual(parse(cat, encode(f)), f);
  assert.deepEqual(parse(cat, 'side=Axis&c=yamato.9,nope.1,uss-iowa.1,<x>.2').counts, { yamato: 1 });
  assert.equal(parse(cat, 'side=Evil').pick, 'Allied');
});
test('switching side drops cards', () => assert.deepEqual(setPick(cat, add(cat, { pick: 'Allied', counts: {} }, 'uss-iowa'), 'Axis').counts, {}));
test('text export lists cards', () => {
  const t = toText(cat, add(cat, { pick: 'UK', counts: {} }, 'hms-belfast'), 'u');
  assert.match(t, /1x HMS BELFAST \(cost 5\)/); assert.match(t, /Ship cost 5 of 30/);
});
