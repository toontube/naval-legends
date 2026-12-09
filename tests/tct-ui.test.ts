import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef } from '../src/lib/tct/units.ts';
import { apply, legal, scriptedDice, type GameEvent } from '../src/lib/tct/engine.ts';
import { QUICKSTART } from '../src/lib/tct/units.ts';
import { newGame, type Action } from '../src/lib/tct/engine.ts';
import { popsFrom, reachOf } from '../src/lib/tct/ui.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);

test('popsFrom turns hits, misses, dodges and sinkings into a short label on the ship they happened to', () => {
  const ev: GameEvent[] = [
    { e: 'hit', uid: 'u1', target: 'u2', weapon: 'main', dmg: 3, base: 3, mod: 0 },
    { e: 'miss', uid: 'u2', target: 'u1', weapon: 'main', roll: 2, need: 4 },
    { e: 'evaded', target: 'u3', roll: 6, need: 5 },
    { e: 'torpHit', target: 'u3', dmg: 1 },
    { e: 'sunk', uid: 'u2' },
    { e: 'turn', side: 'A', round: 2, resources: 3 },
  ];
  assert.deepEqual(popsFrom(ev), [
    { uid: 'u2', text: '-3', kind: 'hit' },
    { uid: 'u1', text: 'Miss', kind: 'miss' },
    { uid: 'u3', text: 'Dodged', kind: 'miss' },
    { uid: 'u3', text: '-1', kind: 'hit' },
    { uid: 'u2', text: 'Sunk', kind: 'sunk' },
  ]);
});

test('reachOf lists the bands the selected ship can move to and the ships it can hit, from the legal actions', () => {
  // Fletcher (u1) is active in your Long, Yukikaze (u2) in the enemy Long.
  const rng = scriptedDice([]);
  let s = newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }, { turn: 5 }); // round 3: 3 resources
  const opening: Action[] = [{ t: 'play', id: 'uss-fletcher' }, { t: 'end' }, { t: 'play', id: 'yukikaze' }, { t: 'end' }, { t: 'activate', uid: 'u1' }];
  for (const a of opening) s = apply(s, a, rng).state;
  const r = reachOf(legal(s), 'u1');
  assert.ok(r.bands.includes(2), 'can steam into the enemy Short');
  assert.ok(!r.bands.includes(0), 'does not offer the band it is already in');
  assert.deepEqual(reachOf(legal(s), 'nobody'), { bands: [], targets: [] });
  assert.deepEqual(r.targets, ['u2'], 'Yukikaze is already in main-battery range');
  s = apply(s, { t: 'move', uid: 'u1', to: 2 }, rng).state;
  assert.deepEqual(reachOf(legal(s), 'u1').targets, ['u2']);
});

import { unitStats } from '../src/lib/tct/ui.ts';
test('unitStats: the stat strip shows speed, armour, main guns and torpedo tubes as real text', () => {
  const d = { id: 'x', name: 'X', fac: 'Allied', kind: 'DD', cost: 3, hp: 4, spd: 36, arm: 'L',
    main: { guns: 5, calibre: 5, pen: 'L', short: true, reach: 1 }, sec: null,
    mounts: [{ side: 'P', tubes: 5, reload: 0 }, { side: 'S', tubes: 5, reload: 0 }], abilities: [], art: true } as const;
  assert.deepEqual(unitStats(d), [['SPD', '36'], ['ARM', 'L'], ['GUN', '5x5'], ['TRP', '10']]);
  assert.deepEqual(unitStats({ ...d, main: null, mounts: [] }).slice(2), [['GUN', '-'], ['TRP', '-']]);
});
