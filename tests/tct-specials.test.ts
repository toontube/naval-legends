// Special (non-ship) cards from Drach's special-upgrades sheet (src/data/cards/special-cards.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSpecials, wiredSpecials } from '../src/lib/tct/specials.ts';
import { newGame, apply, legal, scriptedDice } from '../src/lib/tct/engine.ts';
import { toShipDef } from '../src/lib/tct/units.ts';
import { botAction } from '../src/lib/tct/bot.ts';

const rows = JSON.parse(fs.readFileSync('src/data/cards/special-cards.json', 'utf8'));
const specials = parseSpecials(rows);
const ships = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);

test('all 85 rows parse; only cards whose rule the engine can do exactly are wired', () => {
  assert.equal(specials.length, 85);
  const wired = wiredSpecials(specials).map((s) => `${s.deck}:${s.name}`).sort();
  assert.deepEqual(wired, ['de:Blockade Runner', 'jp:Blockade Runner', 'uk:Liberty Ship', 'uk:Victory Ship', 'us:Liberty Ship', 'us:Victory Ship']);
  assert.equal(specials.find((s) => s.name === 'Convoy')!.effect, null, 'lasting cards wait for an upgrade zone');
});

test('playing Victory Ship costs nothing, gives 2 resources this turn and leaves the hand', () => {
  const victory = specials.find((s) => s.deck === 'us' && s.name === 'Victory Ship')!;
  const s0 = newGame(ships, { A: [victory.id, 'uss-iowa', 'uss-fletcher', 'uss-fletcher', 'hms-belfast'], B: ['yamato', 'yukikaze', 'yukikaze', 'bismarck', 'prinz-eugen'] }, { specials });
  assert.ok(legal(s0).some((a) => a.t === 'play' && a.id === victory.id));
  const { state, events } = apply(s0, { t: 'play', id: victory.id }, scriptedDice([]));
  assert.equal(state.resources, s0.resources + 2);
  assert.ok(!state.hand.A.includes(victory.id));
  assert.equal(state.units.length, 0, 'a special is not a ship on the board');
  assert.deepEqual(events, [{ e: 'special', side: 'A', id: victory.id }]);
});

test('a hand of only special cards with no ships anywhere still loses (Q15 counts ships)', () => {
  const liberty = specials.find((s) => s.deck === 'us' && s.name === 'Liberty Ship')!;
  const s0 = newGame(ships, { A: [liberty.id], B: ['yukikaze', 'yukikaze'] }, { specials, first: 'B' });
  const { state } = apply(s0, { t: 'end' }, scriptedDice([]));
  assert.equal(state.winner?.side, 'B');
});

test('the bot plays a resource card before choosing a ship', () => {
  const liberty = specials.find((s) => s.deck === 'us' && s.name === 'Liberty Ship')!;
  const s0 = newGame(ships, { A: ['uss-fletcher', liberty.id, 'uss-iowa'], B: ['yukikaze', 'yukikaze', 'yamato'] }, { specials });
  assert.deepEqual(botAction(s0, 'cadet'), { t: 'play', id: liberty.id });
});

test('every wired special card has a render the hand can show', () => {
  for (const s of wiredSpecials(specials)) for (const p of [`public/images/cards/render/${s.id}.webp`, `public/images/cards/render/sm/${s.id}.webp`]) assert.ok(fs.existsSync(p), `missing ${p}`);
});
