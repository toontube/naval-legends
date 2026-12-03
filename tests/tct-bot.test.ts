import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef } from '../src/lib/tct/units.ts';
import { apply, newGame, legal, type State, type Action } from '../src/lib/tct/engine.ts';
import { botAction } from '../src/lib/tct/bot.ts';
import { simulate } from '../src/lib/tct/sim.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
const hit = () => 0.99; // every die shows 6
const run = (s: State, acts: Action[]) => acts.reduce((st, a) => apply(st, a, hit).state, s);
const end: Action = { t: 'end' };
const uid = (s: State, id: string) => s.units.find((u) => u.id === id)!.uid;

test('bot only ever returns legal actions and finishes its turn', () => {
  let s = newGame(defs, { A: ['uss-iowa', 'hms-belfast', 'uss-fletcher'], B: ['bismarck', 'prinz-eugen', 'yukikaze'] }, { turn: 9 });
  s = run(s, [end]); // Axis to act with 10 resources
  for (let i = 0; i < 50 && s.active === 'B'; i++) {
    const a = botAction(s);
    assert.ok(legal(s).some((l) => JSON.stringify(l) === JSON.stringify(a)), JSON.stringify(a));
    s = apply(s, a, hit).state;
  }
  assert.equal(s.active, 'A');
});

test('rule 3: plays the most expensive ship it can afford', () => {
  const s = run(newGame(defs, { A: ['uss-fletcher'], B: ['bismarck', 'prinz-eugen', 'yukikaze'] }, { turn: 7 }), [end]); // B has 8
  assert.deepEqual(botAction(s), { t: 'play', id: 'bismarck' });
});

test('rule 6: shoots the ship this shot would sink before a bigger target', () => {
  let s = newGame(defs, { A: ['uss-iowa', 'uss-fletcher'], B: ['bismarck'] }, { turn: 23 });
  s = run(s, [{ t: 'play', id: 'uss-iowa' }, end, { t: 'play', id: 'bismarck' }, end, { t: 'play', id: 'uss-fletcher' }, end]);
  s = run(s, [{ t: 'activate', uid: uid(s, 'bismarck') }]);
  assert.deepEqual(botAction(s), { t: 'fire', uid: uid(s, 'bismarck'), weapon: 'main', target: uid(s, 'uss-fletcher') });
});

test('with no enemy afloat, the bot advances toward the enemy Long to hold it', () => {
  let s = newGame(defs, { A: ['uss-fletcher'], B: ['yukikaze', 'bismarck'] }, { turn: 23 });
  s = run(s, [end, { t: 'play', id: 'yukikaze' }, end, end]); // A still holds Fletcher in hand, nothing in play
  s = run(s, [{ t: 'activate', uid: uid(s, 'yukikaze') }]);
  assert.deepEqual(botAction(s), { t: 'move', uid: uid(s, 'yukikaze'), to: 1 });
});

test('200 bot games all finish with a winner, in a playable number of rounds', () => {
  const r = simulate(defs, 200);
  assert.equal(r.draws, 0);
  assert.ok(r.avgRounds >= 6 && r.avgRounds <= 16, `avg rounds ${r.avgRounds}`);
  assert.ok(r.firstPlayerWins / r.games < 0.75, `first player wins ${r.firstPlayerWins}`);
});
