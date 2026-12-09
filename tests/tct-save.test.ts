import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef } from '../src/lib/tct/units.ts';
import { MISSIONS } from '../src/lib/tct/tutorial.ts';
import { newGame } from '../src/lib/tct/engine.ts';
import { QUICKSTART } from '../src/lib/tct/units.ts';
const tutorialStart = (d: any) => newGame(d, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }, {});
const STEPS = MISSIONS[0].steps;
import { parseSave, SAVE_KEY } from '../src/lib/tct/save.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
const good = () => ({ v: 5, mode: 'free', game: tutorialStart(defs), step: 0, dice: 0, level: 'admiral', started: 1, log: ['x'] });

test('a valid save of the current version restores', () => {
  const s = parseSave(JSON.stringify(good()), defs);
  assert.equal(s?.mode, 'free');
  assert.equal(s?.game.turn, tutorialStart(defs).turn);
});

test('the save key is versioned, so saves from the old engine are never read', () => {
  assert.notEqual(SAVE_KEY, 'tct-play-v2');
});

test('anything malformed, old or finished falls back to a new game (null), never throws', () => {
  const bad: unknown[] = [
    null, '', 'not json{', 'null', '42', '[]',
    { ...good(), v: 2 },
    { ...good(), game: { turn: 5 } },                       // old schema: no hand, no units
    { ...good(), game: { ...tutorialStart(defs), hand: { A: ['no-such-ship'], B: [] } } },
    { ...good(), game: { ...tutorialStart(defs), winner: { side: 'A', how: 'annihilation' } } },
    { ...good(), mode: 'menu' },
    { ...good(), mode: 'tutorial', step: STEPS.length },    // step out of range
    { ...good(), mode: 'tutorial', step: -1 },
    { ...good(), level: 'god' },
    { ...good(), log: 'x' },
  ];
  for (const b of bad) {
    const raw = typeof b === 'string' || b === null ? (b as string | null) : JSON.stringify(b);
    assert.doesNotThrow(() => parseSave(raw, defs));
    assert.equal(parseSave(raw, defs), null, `rejects ${String(raw).slice(0, 80)}`);
  }
});

test('the tutorial is never resumed: it always starts clean', () => {
  assert.equal(parseSave(JSON.stringify({ ...good(), mode: 'tutorial', step: 3 }), defs), null);
});

test('kill marks survive a reload; a save without them (or a broken one) resumes with none', () => {
  const t = { kills: { u1: ['bismarck'] }, by: { u1: { side: 'A', id: 'iowa' } }, launcher: {} };
  assert.deepEqual(parseSave(JSON.stringify({ ...good(), tally: t }), defs)?.tally, t);
  assert.deepEqual(parseSave(JSON.stringify(good()), defs)?.tally.kills, {});
  assert.deepEqual(parseSave(JSON.stringify({ ...good(), tally: { kills: { u1: 'x' }, by: {}, launcher: {} } }), defs)?.tally.kills, {});
});

// Bug (Dec 2026): the page wrote saves as v3 while the loader only reads v5, so no free battle ever resumed.
// The page now writes through serializeSave, so writer and reader share one version.
test('a free battle written by the page reads back on reload', async () => {
  const { serializeSave } = await import('../src/lib/tct/save.ts');
  const game = tutorialStart(defs);
  const raw = serializeSave({ game, level: 'cadet', started: 7, log: ['opening'], tally: { kills: {}, by: {}, launcher: {} } });
  const s = parseSave(raw, defs);
  assert.ok(s, 'saved battle must load');
  assert.equal(s.level, 'cadet');
  assert.equal(s.started, 7);
  assert.deepEqual(s.game.hand, game.hand);
});

test('a saved battle with special cards in hand reads back with their current rules', async () => {
  const { serializeSave } = await import('../src/lib/tct/save.ts');
  const { parseSpecials } = await import('../src/lib/tct/specials.ts');
  const specials = parseSpecials(JSON.parse(fs.readFileSync('src/data/cards/special-cards.json', 'utf8')));
  const game = newGame(defs, { A: ['sp-us-liberty-ship', 'uss-iowa'], B: ['yamato'] }, { specials });
  const raw = serializeSave({ game, level: 'admiral', started: 1, log: [], tally: { kills: {}, by: {}, launcher: {} } });
  assert.equal(parseSave(raw, defs, specials)?.game.specials?.['sp-us-liberty-ship']?.effect?.n, 1);
  assert.equal(parseSave(raw, defs), null, 'without the special cards loaded the save is not readable');
});
