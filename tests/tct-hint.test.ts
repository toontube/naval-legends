import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef, QUICKSTART } from '../src/lib/tct/units.ts';
import { apply, newGame, legal, seeded, type State } from '../src/lib/tct/engine.ts';
import { botAction } from '../src/lib/tct/bot.ts';
import { turnHint } from '../src/lib/tct/describe.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);

test('broke turn: the hint says end your turn and flags End turn as the next move', () => {
  // Max's screenshot: resources below the cheapest card, no ship at sea.
  const s: State = { ...newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }), resources: 1 };
  assert.deepEqual(turnHint(s), { text: 'Not enough resources. End your turn to gain more.', endTurn: true });
});

test('the hint never tells the player to do something impossible (bot games, every player turn)', () => {
  let checked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const rng = seeded(seed);
    let s = newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }, { first: seed % 2 ? 'A' : 'B' });
    for (let i = 0; i < 3000 && !s.winner; i++) {
      if (s.active === 'A' && !s.activeUid) {
        const acts = legal(s);
        const h = turnHint(s);
        if (/Play a ship/.test(h.text)) assert.ok(acts.some((a) => a.t === 'play'), `seed ${seed}: told to play, none playable`);
        if (/Select one of your ships/.test(h.text)) assert.ok(acts.some((a) => a.t === 'activate'), `seed ${seed}: told to select, none can act`);
        if (h.endTurn) assert.ok(!acts.some((a) => a.t === 'play' || a.t === 'activate'), `seed ${seed}: told to end with moves left`);
        checked++;
      }
      s = apply(s, botAction(s, 'admiral'), rng).state;
    }
  }
  assert.ok(checked > 100);
});
