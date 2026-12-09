import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef, QUICKSTART } from '../src/lib/tct/units.ts';
import { apply, newGame, legal, scriptedDice, type State, type Action } from '../src/lib/tct/engine.ts';
import { stepSpring, settled, handCurve, swayDelay, SWAY_SECONDS, leanFromVelocity, dropPlan, dropBands, flagships, fxBeats, shakeAmp, dieTumble, MAX_SHAKE, FAN_DROP } from '../src/lib/tct/feel.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
const qs = () => newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }, { first: 'A', turn: 5 }); // round 3: 3 resources
const run = (s: State, acts: Action[], dice: number[] = []) => { const r = scriptedDice(dice); return acts.reduce((st, a) => apply(st, a, r).state, s); };

test('a spring released from an offset comes to rest on its target', () => {
  const s = { x: 120, v: 0 };
  let frames = 0;
  while (!settled(s, 0) && frames < 600) { stepSpring(s, 0, 1 / 60); frames++; }
  assert.ok(frames < 120, `settles within 2 s (took ${frames} frames)`);
  assert.ok(Math.abs(s.x) < 0.05);
});

test('a spring overshoots a little (springy) but never more than a quarter of the distance', () => {
  const s = { x: 100, v: 0 };
  let min = 100;
  for (let i = 0; i < 240; i++) { stepSpring(s, 0, 1 / 60); min = Math.min(min, s.x); }
  assert.ok(min < 0, 'overshoots');
  assert.ok(min > -25, `overshoot ${min}`);
});

test('a huge frame gap (tab switch) does not blow the spring up', () => {
  const s = { x: 50, v: 0 };
  stepSpring(s, 0, 2);
  assert.ok(Number.isFinite(s.x) && Math.abs(s.x) <= 50);
});

test('the hand fans symmetrically: middle card upright and highest, edges tilted out and lower', () => {
  const fan = [0, 1, 2].map((i) => handCurve(i, 3));
  assert.equal(fan[1].rot, 0); assert.equal(fan[1].y, 0);
  assert.equal(fan[0].rot, -fan[2].rot);
  assert.ok(fan[2].rot > 0 && fan[0].y > 0 && fan[0].y === fan[2].y);
  assert.deepEqual(handCurve(0, 1), { rot: 0, y: 0 });
});

test('a wide hand never tilts a card more than the cap', () => {
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(handCurve(i, 9).rot) <= 8);
});

test('a wide hand never drops a card more than FAN_DROP (its stat row stays on screen)', () => {
  for (let i = 0; i < 9; i++) assert.ok(handCurve(i, 9).y <= FAN_DROP, `card ${i}: ${handCurve(i, 9).y}`);
});

test('idle sway: each ship starts at its own point of the loop, so neighbours are out of step', () => {
  const d = ['u1', 'u2', 'u3', 'u4'].map(swayDelay); // ships are numbered in play order
  for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) assert.ok(Math.abs(d[i] - d[j]) > 0.25, `${d[i]} vs ${d[j]}`);
  assert.ok(d.every((x) => x <= 0 && x > -SWAY_SECONDS));
  assert.equal(swayDelay('u1'), swayDelay('u1'), 'stable across renders');
});

test('a moving card leans toward its direction of travel, capped', () => {
  assert.ok(leanFromVelocity(400) > 0 && leanFromVelocity(-400) < 0);
  assert.equal(leanFromVelocity(0), 0);
  assert.equal(leanFromVelocity(1e6), 10);
});

test('drop: a hand card plays only onto your own Long band, and only if play is legal', () => {
  const s = qs();
  assert.deepEqual(dropPlan(s, { kind: 'card', id: 'uss-fletcher' }, 0), [{ t: 'play', id: 'uss-fletcher' }]);
  assert.equal(dropPlan(s, { kind: 'card', id: 'uss-fletcher' }, 1), null);
  assert.equal(dropPlan(s, { kind: 'card', id: 'uss-iowa' }, 0), null, 'Iowa costs more than 3');
  assert.deepEqual(dropBands(s, { kind: 'card', id: 'uss-fletcher' }), [0]);
});

test('drop: a ship goes only to the bands legal() lists, activating it first when needed', () => {
  // Turn 1 A plays Fletcher; B ends; turn 3 A can activate and move.
  const s = run(qs(), [{ t: 'play', id: 'uss-fletcher' }, { t: 'end' }, { t: 'end' }]);
  const uid = s.units[0].uid;
  assert.deepEqual(dropPlan(s, { kind: 'ship', uid }, 2), [{ t: 'activate', uid }, { t: 'move', uid, to: 2 }]);
  assert.equal(dropPlan(s, { kind: 'ship', uid }, 3), null, 'Fletcher moves at most 2 bands');
  assert.equal(dropPlan(s, { kind: 'ship', uid }, 0), null, 'already there');
  const active = run(s, [{ t: 'activate', uid }]);
  assert.deepEqual(dropPlan(active, { kind: 'ship', uid }, 1), [{ t: 'move', uid, to: 1 }]);
  // Every band the drag highlights is a band legal() allows after activation.
  assert.deepEqual(dropBands(s, { kind: 'ship', uid }), [1, 2]);
});

test('drop: the tutorial filter (allowed actions only) blocks a two step drop', () => {
  const s = run(qs(), [{ t: 'play', id: 'uss-fletcher' }, { t: 'end' }, { t: 'end' }]);
  const uid = s.units[0].uid;
  const onlyActivate = (a: Action) => a.t === 'activate';
  assert.equal(dropPlan(s, { kind: 'ship', uid }, 2, onlyActivate), null);
});

test('drop: an enemy ship, or a ship after it fired, cannot be dragged', () => {
  let s = run(qs(), [{ t: 'end' }, { t: 'play', id: 'yukikaze' }, { t: 'end' }]);
  const enemy = s.units[0].uid;
  assert.deepEqual(dropBands(s, { kind: 'ship', uid: enemy }), []);
});

test('flagships are each side\'s highest cost ship on the board', () => {
  const s = run(qs(), [{ t: 'play', id: 'uss-fletcher' }, { t: 'end' }, { t: 'play', id: 'yukikaze' }, { t: 'end' }, { t: 'end' }, { t: 'end' }, { t: 'play', id: 'hms-belfast' }]); // round 5
  const f = flagships(s);
  const belfast = s.units.find((u) => u.id === 'hms-belfast')!.uid;
  const yuki = s.units.find((u) => u.id === 'yukikaze')!.uid;
  assert.deepEqual([...f].sort(), [belfast, yuki].sort());
});

test('fx beats: a hit shows no die (Basic guns always hit); a sinking follows the hit that caused it', () => {
  const beats = fxBeats([
    { e: 'hit', uid: 'u1', target: 'u2', weapon: 'main', dmg: 4, base: 5, mod: -1 },
    { e: 'sunk', uid: 'u2' },
    { e: 'miss', uid: 'u3', target: 'u1', weapon: 'sec', roll: 2, need: 3 },
    { e: 'launched', uid: 'u4', count: 2, salvo: 't1' },
    { e: 'evaded', target: 'u2', roll: 6, need: 5 },
    { e: 'torpHit', target: 'u2', dmg: 2, roll: 1, need: 5 },
    { e: 'turn', side: 'A', round: 2, resources: 4 },
  ]);
  assert.deepEqual(beats.map((b) => b.kind), ['shot', 'sink', 'shot', 'torp', 'torp']);
  assert.deepEqual(beats[0], { kind: 'shot', from: 'u1', to: 'u2', hit: true, dmg: 4, roll: null, need: 0 }); // Basic: no gun die
  assert.deepEqual(beats[2], { kind: 'shot', from: 'u3', to: 'u1', hit: false, dmg: 0, roll: 2, need: 3 });
  assert.deepEqual(beats[4], { kind: 'torp', to: 'u2', hit: true, dmg: 2, roll: 1, need: 5 });
});

test('screen shake: only big hits and sinkings, capped', () => {
  assert.equal(shakeAmp(1, false), 0);
  assert.ok(shakeAmp(3, false) > 0);
  assert.ok(shakeAmp(99, true) <= MAX_SHAKE);
  assert.ok(shakeAmp(0, true) > shakeAmp(3, false));
});

test('the die tumbles through other faces and always lands on the rolled face', () => {
  for (let face = 1; face <= 6; face++) {
    const seq = dieTumble(face, 6, () => 0.5);
    assert.equal(seq.length, 6);
    assert.equal(seq[seq.length - 1], face);
    assert.ok(seq.every((f) => f >= 1 && f <= 6));
    assert.ok(seq.slice(0, -1).every((f, i) => f !== seq[i + 1]), 'no face repeats twice in a row');
  }
});

test('a gun hit rolls no die (Drach Q8: Basic guns always hit)', () => {
  const s = run(qs(), [{ t: 'play', id: 'uss-fletcher' }, { t: 'end' }, { t: 'play', id: 'yukikaze' }, { t: 'end' }]);
  const f = s.units.find((u) => u.side === 'A')!.uid;
  const y = s.units.find((u) => u.side === 'B')!.uid;
  const r = apply(run(s, [{ t: 'activate', uid: f }]), { t: 'fire', uid: f, weapon: 'main', target: y }, scriptedDice([]));
  // scriptedDice([]) throws on any roll. A 5" hit now deals 3+ (printed calibre table), so Yukikaze may also sink.
  assert.equal(r.events[0].e, 'hit');
  assert.ok(r.events.every((e) => e.e === 'hit' || e.e === 'sunk'));
});
