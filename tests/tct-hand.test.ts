import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef, STARTER } from '../src/lib/tct/units.ts';
import { apply, newGame, seeded, type Side } from '../src/lib/tct/engine.ts';
import { RULES } from '../src/lib/tct/rules.config.ts';
import { handKeys } from '../src/lib/tct/ui.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);

// Drach bug report (free play): "it adds the entire hand to the hand every turn". Rule (Q18): open with 7, draw 1 per turn.
test('free play: hand opens at 7 and each player draws exactly 1 at the start of their own turn', () => {
  const rng = seeded(7);
  let s = newGame(defs, { A: STARTER.Allied, B: STARTER.Axis }, { first: 'A', rng });
  assert.equal(RULES.OPENING_HAND, 7);
  assert.deepEqual([s.hand.A.length, s.hand.B.length], [7, 7]);
  const fleet = { A: STARTER.Allied.length, B: STARTER.Axis.length };
  const total = (side: Side) => s.hand[side].length + s.deck[side].length + s.units.filter((u) => u.side === side).length;
  for (let i = 0; i < 8; i++) {
    const next: Side = s.active === 'A' ? 'B' : 'A';
    const before = s.hand[next].length;
    s = apply(s, { t: 'end' }, rng).state;
    assert.equal(s.active, next);
    assert.equal(s.hand[next].length, before + 1, `turn ${s.turn}: ${next} draws one`);
    assert.equal(total('A'), fleet.A, 'no card duplicated for A');
    assert.equal(total('B'), fleet.B, 'no card duplicated for B');
  }
});

// Root cause of the report: the hand rendered `key={id}`, and the starter decks hold copies (7 Fletchers, 9 Yukikaze).
// Duplicate React keys make the reconciler duplicate and drop card nodes on every hand change. Each card needs its own key.
test('hand keys are unique for duplicate copies and stable for cards that stay in hand', () => {
  const keys = handKeys(['uss-fletcher', 'hms-belfast', 'uss-fletcher', 'uss-fletcher']);
  assert.equal(new Set(keys).size, 4);
  // Drawing a card appends a key; the cards already in hand keep theirs.
  assert.deepEqual(handKeys(['uss-fletcher', 'hms-belfast', 'uss-fletcher', 'uss-fletcher', 'uss-fletcher']).slice(0, 4), keys);
});
