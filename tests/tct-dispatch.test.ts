import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef, QUICKSTART } from '../src/lib/tct/units.ts';
import { newGame, type State, type GameEvent } from '../src/lib/tct/engine.ts';
import { dispatchLine } from '../src/lib/tct/describe.ts';
import { admit, dwellMs, QUEUE_CAP, plainText } from '../src/lib/tct/dispatch.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
// A board with one ship per side: u1 (yours, side A) and u2 (theirs, side B).
function board(): State {
  const s = newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }, { first: 'A' });
  const a = s.hand.A[0], b = s.hand.B[0];
  s.units = [
    { uid: 'u1', id: a, side: 'A', band: 0, hp: 5 } as State['units'][number],
    { uid: 'u2', id: b, side: 'B', band: 3, hp: 5 } as State['units'][number],
  ];
  return s;
}
const s = board();
const nameA = s.defs[s.units[0].id].name, nameB = s.defs[s.units[1].id].name;
const line = (e: GameEvent) => dispatchLine(s, s, e, 'A', 'Captain Hara');

test('every engine event that matters gets its own icon, and bookkeeping events get no line', () => {
  const cases: [GameEvent, string][] = [
    [{ e: 'hit', uid: 'u1', target: 'u2', weapon: 'main', dmg: 2, base: 2, mod: 0 }, 'hit'],
    [{ e: 'miss', uid: 'u1', target: 'u2', weapon: 'main', roll: 2, need: 4 }, 'miss'],
    [{ e: 'launched', uid: 'u1', count: 2, salvo: 't1-u1' }, 'launched'],
    [{ e: 'torpHit', target: 'u2', dmg: 4 }, 'torpHit'],
    [{ e: 'evaded', target: 'u2', roll: 5, need: 4 }, 'evaded'],
    [{ e: 'sunk', uid: 'u2' }, 'sunk'],
    [{ e: 'turn', side: 'A', round: 1, resources: 11 }, 'turn'],
    [{ e: 'played', side: 'A', uid: 'u1', id: s.units[0].id }, 'played'],
    [{ e: 'moved', uid: 'u1', from: 0, to: 1 }, 'move'],
    [{ e: 'holding', side: 'A', count: 1 }, 'hold'],
    [{ e: 'win', side: 'A', how: 'annihilation' }, 'win'],
  ];
  for (const [e, icon] of cases) assert.equal(line(e)?.icon, icon, e.e);
  assert.equal(line({ e: 'activated', uid: 'u1' }), null);
});

test('a hit names both ships as ship parts and shows the damage', () => {
  const l = line({ e: 'hit', uid: 'u1', target: 'u2', weapon: 'main', dmg: 2, base: 2, mod: 0 })!;
  assert.deepEqual(l.parts.filter((p) => typeof p !== 'string'), [{ ship: nameA }, { ship: nameB }]);
  assert.match(plainText(l), new RegExp(`${nameA} hits ${nameB}.*-2`));
  assert.equal(l.side, 'own');
  assert.equal(l.tier, 'small');
});

test('big hits and torpedo hits at BIG_HIT or more are big lines; a sinking is its own tier and is spoken assertively', () => {
  assert.equal(line({ e: 'hit', uid: 'u2', target: 'u1', weapon: 'main', dmg: 3, base: 3, mod: 0 })!.tier, 'big');
  assert.equal(line({ e: 'hit', uid: 'u2', target: 'u1', weapon: 'main', dmg: 3, base: 3, mod: 0 })!.side, 'enemy');
  assert.equal(line({ e: 'torpHit', target: 'u1', dmg: 4 })!.tier, 'big');
  const sunk = line({ e: 'sunk', uid: 'u2' })!;
  assert.equal(sunk.tier, 'sunk');
  assert.equal(sunk.side, 'own', 'an enemy ship going down is good news for you');
  assert.equal(sunk.assertive, `${nameB} sunk.`);
});

test('your turn is spoken assertively with its resources; the enemy turn is not', () => {
  const mine = line({ e: 'turn', side: 'A', round: 1, resources: 11 })!;
  assert.equal(mine.assertive, 'Your turn, 11 resources.');
  assert.match(plainText(mine), /Your watch\. 11 resources/);
  assert.equal(line({ e: 'turn', side: 'B', round: 1, resources: 4 })!.assertive, undefined);
});

test('lines that wait for an animation say which beat they wait for', () => {
  assert.equal(line({ e: 'hit', uid: 'u1', target: 'u2', weapon: 'main', dmg: 1, base: 1, mod: 0 })!.cue, 'shot');
  assert.equal(line({ e: 'miss', uid: 'u1', target: 'u2', weapon: 'main', roll: 1, need: 4 })!.cue, 'shot');
  assert.equal(line({ e: 'evaded', target: 'u2', roll: 5, need: 4 })!.cue, 'torp');
  assert.equal(line({ e: 'torpHit', target: 'u2', dmg: 1 })!.cue, 'torp');
  assert.equal(line({ e: 'sunk', uid: 'u2' })!.cue, 'sink');
  assert.equal(line({ e: 'turn', side: 'A', round: 1, resources: 3 })!.cue, 'turn');
  assert.equal(line({ e: 'launched', uid: 'u1', count: 1, salvo: 'x' })!.cue, null);
});

test('a sunk ship is still named from the state before it went', () => {
  const after = { ...s, units: s.units.filter((u) => u.uid !== 'u2') };
  assert.equal(plainText(dispatchLine(s, after, { e: 'sunk', uid: 'u2' }, 'A', 'X')!).startsWith(nameB), true);
});

test('dwell: big lines stay twice as long as small ones, a sinking longest, and fast halves them', () => {
  assert.equal(dwellMs('small', false), 700);
  assert.equal(dwellMs('big', false), 1400);
  assert.equal(dwellMs('sunk', false), 1600);
  assert.equal(dwellMs('big', true), 700);
});

test('the waiting queue keeps only the newest three; older lines go straight to history', () => {
  let w: number[] = [];
  const skipped: number[] = [];
  for (let i = 1; i <= 10; i++) { const r = admit(w, i); w = r.waiting; skipped.push(...r.skipped); }
  assert.equal(QUEUE_CAP, 3);
  assert.deepEqual(w, [8, 9, 10]);
  assert.deepEqual(skipped, [1, 2, 3, 4, 5, 6, 7]);
});
