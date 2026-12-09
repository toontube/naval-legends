import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef, QUICKSTART } from '../src/lib/tct/units.ts';
import { apply, newGame, legal, damage, scriptedDice, type State, type Action, type Rng } from '../src/lib/tct/engine.ts';
import { PEN_VS_ARM, WEIGHTS, calibreDamage } from '../src/lib/tct/tables.ts';
import { RULES } from '../src/lib/tct/rules.config.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
const byId = (id: string) => defs.find((d: any) => d.id === id)!;
const qs = () => newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis });
const noDice: Rng = () => { throw new Error('no dice expected'); };
const run = (s: State, acts: Action[], rng: Rng = noDice) => acts.reduce((st, a) => apply(st, a, rng).state, s);
const end: Action = { t: 'end' };
// Skip to side A's turn in round n, where both players have n resources (Drach Q16: resources = round, from 1).
const toTurn = (n: number) => run(qs(), Array.from({ length: 2 * n - 2 }, () => end));
const uidOf = (s: State, id: string) => s.units.find((u) => u.id === id)!.uid;

test('PEN vs ARM table matches every cell of the published Basic rules table', () => {
  const html = fs.readFileSync('src/data/cards/rules-basic.html', 'utf8');
  const rows = [...html.matchAll(/<tr>\s*<t[hd][^>]*>(UH|VH|H|M|L|VL)<\/t[hd]>((?:\s*<td[^>]*>[^<]*<\/td>){6})/g)];
  assert.equal(rows.length, 6);
  for (const [, pen, cells] of rows) {
    const nums = [...cells.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => Number(m[1].replace('+', '').replace('−', '-')));
    assert.deepEqual(nums, WEIGHTS.map((arm) => PEN_VS_ARM[pen as 'UH'][arm]), `row ${pen}`);
  }
});

test('card parser reads batteries, weights and split torpedo mounts', () => {
  assert.deepEqual(byId('uss-iowa').main, { guns: 9, calibre: 16, short: false, pen: 'VH', reach: 3 });
  assert.equal(byId('uss-iowa').sec!.short, true);
  assert.deepEqual(byId('hms-belfast').mounts, [{ side: 'P', tubes: 3, reload: 0 }, { side: 'S', tubes: 3, reload: 0 }]);
  assert.deepEqual(byId('uss-fletcher').mounts, [{ side: 'C', tubes: 10, reload: 0 }]);
  assert.equal(byId('uss-fletcher').sec, null);
});

test('damage = calibre table + PEN vs ARM, never below the minimum', () => {
  const iowaOnBismarck = damage(byId('uss-iowa').main!, byId('bismarck'));
  assert.equal(iowaOnBismarck.dmg, calibreDamage(16) - 1);
  assert.throws(() => calibreDamage(120), /no damage row/);
  assert.equal(damage(byId('uss-fletcher').main!, byId('bismarck')).dmg, RULES.MIN_DAMAGE);
});

test('resources per round from 1, both players the same, capped, unspent ones lost', () => {
  let s = qs();
  assert.equal(s.resources, 1);
  s = run(s, [end]);
  assert.equal(s.resources, 1); // second player, same round
  s = run(s, [end]);
  assert.equal(s.resources, 2);
  s = run(s, Array.from({ length: 30 }, () => end));
  assert.equal(s.resources, RULES.MAX_RESOURCES);
});

test('a ship costs its card cost, enters its own Long and cannot activate the turn it is played', () => {
  const s = run(toTurn(3), [{ t: 'play', id: 'uss-fletcher' }]);
  assert.equal(s.resources, 0);
  const u = s.units[0];
  assert.equal(u.band, 0);
  assert.throws(() => apply(s, { t: 'activate', uid: u.uid }, noDice));
  assert.throws(() => apply(toTurn(3), { t: 'play', id: 'uss-iowa' }, noDice), /cannot play/); // too expensive
});

test('activation costs 1; speed 7 moves two bands; cannot enter or pass an enemy band', () => {
  let s = run(toTurn(3), [{ t: 'play', id: 'uss-fletcher' }, end, { t: 'play', id: 'yukikaze' }, end]); // A turn 5
  const f = uidOf(s, 'uss-fletcher');
  s = run(s, [{ t: 'activate', uid: f }]);
  assert.equal(s.resources, 3); // round 4: 4 resources, minus 1
  assert.throws(() => apply(s, { t: 'move', uid: f, to: 3 }, noDice)); // Yukikaze holds band 3
  s = run(s, [{ t: 'move', uid: f, to: 2 }]);
  assert.equal(s.units.find((u) => u.uid === f)!.band, 2);
  assert.throws(() => apply(s, { t: 'move', uid: f, to: 1 }, noDice)); // one move per activation
});

test('guns always hit with no die (Basic); once a ship fires it may not move', () => {
  let s = run(toTurn(3), [{ t: 'play', id: 'uss-fletcher' }, end, { t: 'play', id: 'yukikaze' }, end]);
  const f = uidOf(s, 'uss-fletcher'), y = uidOf(s, 'yukikaze');
  s = run(s, [{ t: 'activate', uid: f }, { t: 'fire', uid: f, weapon: 'main', target: y }]); // noDice: a roll would throw
  // Printed calibre table (2026-12-04): a 5" gun deals 3+, so Yukikaze (3 HP) may sink; a sunk ship leaves the board.
  assert.equal(s.units.find((u) => u.uid === y)?.hp ?? 0, Math.max(0, 3 - damage(byId('uss-fletcher').main!, byId('yukikaze')).dmg));
  assert.ok(!legal(s).some((a) => a.t === 'move'));
});

test('secondary and Short-range main reach only the adjacent band; long main reaches any band', () => {
  let s = run(toTurn(9), [{ t: 'play', id: 'uss-iowa' }, end, { t: 'play', id: 'yukikaze' }, end]);
  const iowa = uidOf(s, 'uss-iowa');
  s = run(s, [{ t: 'activate', uid: iowa }]);
  const fires = legal(s).filter((a) => a.t === 'fire');
  assert.deepEqual(fires.map((a) => (a as any).weapon), ['main']); // Yukikaze is 3 bands away: no secondary
});

test('torpedoes: dodge roll by speed, each hit deals 1D6, a salvo travels on', () => {
  let s = run(toTurn(3), [{ t: 'play', id: 'uss-fletcher' }, end, { t: 'play', id: 'yukikaze' }, end]);
  const f = uidOf(s, 'uss-fletcher');
  s = run(s, [{ t: 'activate', uid: f }, { t: 'move', uid: f, to: 2 }]);
  // 10 tubes (central launcher) -> 3 torpedoes into band 3. Yukikaze (SPD 7) evades on 4+: evade, evade, then hit
  // for 1 on the die +1 because Yukikaze has no TDS.
  const r = apply(s, { t: 'torp', uid: f, mount: 0 }, scriptedDice([4, 6, 1, 1]));
  assert.deepEqual(r.events.map((e) => e.e), ['launched', 'evaded', 'evaded', 'torpHit']);
  assert.equal((r.events[3] as any).dmg, 2);
  assert.equal(r.state.units.find((u) => u.id === 'yukikaze')!.hp, 1);
  assert.equal(RULES.EVADE(2), 6); assert.equal(RULES.EVADE(5), 5); assert.equal(RULES.EVADE(7), 4);
});

test('split port/starboard mounts: one side per turn, each side once, the other side next turn', () => {
  let s = run(toTurn(5), [{ t: 'play', id: 'hms-belfast' }, end, end]);
  const b = uidOf(s, 'hms-belfast');
  s = run(s, [{ t: 'activate', uid: b }, { t: 'torp', uid: b, mount: 0 }]);
  assert.ok(!legal(s).some((a) => a.t === 'torp'), 'the other side may not fire in the same turn');
  s = run(s, [end, end, { t: 'activate', uid: b }]);
  assert.deepEqual(legal(s).filter((a) => a.t === 'torp'), [{ t: 'torp', uid: b, mount: 1 }]);
});

test('central launcher: all tubes in one shot, once per game', () => {
  let s = run(toTurn(3), [{ t: 'play', id: 'uss-fletcher' }, end, end]);
  const f = uidOf(s, 'uss-fletcher');
  s = run(s, [{ t: 'activate', uid: f }, { t: 'torp', uid: f, mount: 0 }, end, end, { t: 'activate', uid: f }]);
  assert.ok(!legal(s).some((a) => a.t === 'torp'));
});

test('annihilation: sinking the last ship with an empty hand wins', () => {
  let s = newGame(defs, { A: ['uss-iowa'], B: ['yukikaze'] }, { turn: 23 });
  s = run(s, [{ t: 'play', id: 'uss-iowa' }, end, { t: 'play', id: 'yukikaze' }, end]);
  const r = apply(run(s, [{ t: 'activate', uid: uidOf(s, 'uss-iowa') }]), { t: 'fire', uid: uidOf(s, 'uss-iowa'), weapon: 'main', target: uidOf(s, 'yukikaze') }, noDice);
  assert.deepEqual(r.state.winner, { side: 'A', how: 'annihilation' });
  assert.deepEqual(legal(r.state), []);
});

test('hold the enemy Long: two own turns in a row with sole control wins; a shared band does not count', () => {
  let s = newGame(defs, { A: ['uss-fletcher', 'uss-iowa'], B: ['yukikaze', 'bismarck'] }, { turn: 23 });
  s = run(s, [{ t: 'play', id: 'uss-fletcher' }, end, end]);
  const f = uidOf(s, 'uss-fletcher');
  s = run(s, [{ t: 'activate', uid: f }, { t: 'move', uid: f, to: 2 }, end, end, { t: 'activate', uid: f }, { t: 'move', uid: f, to: 3 }, end]);
  assert.equal(s.hold.A, 1);
  const shared = run(s, [{ t: 'play', id: 'yukikaze' }, end, end]);
  assert.equal(shared.hold.A, 0);
  const won = run(s, [end, end]);
  assert.deepEqual(won.winner, { side: 'A', how: 'hold-long' });
});

test('malformed actions throw instead of passing silently', () => {
  let s = run(toTurn(3), [{ t: 'play', id: 'uss-fletcher' }, end, end]);
  const f = uidOf(s, 'uss-fletcher');
  s = run(s, [{ t: 'activate', uid: f }]);
  for (const m of [-1, 0.5, 1]) assert.throws(() => apply(s, { t: 'torp', uid: f, mount: m }, noDice), /cannot launch/);
  assert.throws(() => apply(s, { t: 'bogus' } as any, noDice), /unknown action/);
  assert.throws(() => apply(s, { t: 'play', id: 'nope' }, noDice), /cannot play/);
});

test('deck: shuffle with the rng, draw 7 to open, draw 1 at the start of each turn', () => {
  const deck = ['uss-fletcher', 'uss-fletcher', 'uss-fletcher', 'hms-belfast', 'hms-belfast', 'uss-iowa', 'uss-iowa', 'uss-iowa', 'hms-warspite'];
  const s = newGame(defs, { A: deck, B: deck }, { rng: scriptedDice([1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4]) });
  assert.equal(s.hand.A.length, 7);
  assert.equal(s.deck.A.length, 2);
  assert.deepEqual([...s.hand.A, ...s.deck.A].sort(), [...deck].sort());
  const r = apply(s, end, noDice);
  assert.equal(r.state.hand.B.length, 8);
  assert.deepEqual(r.events.map((e) => e.e), ['turn', 'drew']);
});

test('run out of cards: you lose only when no ships in play, none in hand and the deck is empty', () => {
  let s = newGame(defs, { A: ['uss-iowa'], B: ['yukikaze', 'yukikaze', 'yukikaze', 'yukikaze', 'yukikaze', 'yukikaze', 'yukikaze', 'bismarck'] }, { turn: 23 });
  assert.deepEqual(s.deck.B, ['bismarck']);
  s = run(s, [{ t: 'play', id: 'uss-iowa' }, end, { t: 'play', id: 'yukikaze' }, end]);
  const iowa = uidOf(s, 'uss-iowa');
  s = run(s, [{ t: 'activate', uid: iowa }, { t: 'fire', uid: iowa, weapon: 'main', target: uidOf(s, 'yukikaze') }]);
  assert.equal(s.winner, undefined); // B still holds ships in hand
});

test('enemy Long: you may not enter it while an enemy card is there (Drach Q12)', () => {
  let s = newGame(defs, { A: ['uss-fletcher'], B: ['yukikaze'] }, { turn: 23 });
  s = run(s, [{ t: 'play', id: 'uss-fletcher' }, end, { t: 'play', id: 'yukikaze' }, end]);
  const f = uidOf(s, 'uss-fletcher');
  s = run(s, [{ t: 'activate', uid: f }, { t: 'move', uid: f, to: 2 }, end, end, { t: 'activate', uid: f }]);
  assert.ok(legal(s).some((a) => a.t === 'move'), 'Fletcher can still move');
  assert.ok(!legal(s).some((a) => a.t === 'move' && a.to === 3), 'Yukikaze sits in the enemy Long');
});
