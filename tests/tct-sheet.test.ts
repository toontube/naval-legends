// Drach's faction sheets (usn.json, ijn.json) -> playable ShipDefs, and the rules the sheets add (C launchers,
// reloads, NONE armour, range letters, the 8 special abilities).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseBattery, parseTorpedoes, sheetArmour, factionDefs, factionFleet } from '../src/lib/tct/sheet.ts';
import { apply, newGame, legal, damage, scriptedDice, type State, type Action, type Rng } from '../src/lib/tct/engine.ts';
import type { ShipDef } from '../src/lib/tct/units.ts';

const usn = JSON.parse(fs.readFileSync('src/data/cards/factions/usn.json', 'utf8'));
const ijn = JSON.parse(fs.readFileSync('src/data/cards/factions/ijn.json', 'utf8'));
const defs = [...factionDefs(usn), ...factionDefs(ijn)];
const byName = (n: string, special = false) => defs.find((d) => d.name === n && !!d.abilities.length === special) ?? defs.find((d) => d.name === n)!;
const noDice: Rng = () => { throw new Error('no dice expected'); };
const run = (s: State, acts: Action[], rng: Rng = noDice) => acts.reduce((st, a) => apply(st, a, rng).state, s);
const end: Action = { t: 'end' };
const uidOf = (s: State, id: string) => s.units.find((u) => u.id === id)!.uid;
// A late-round game where both decks are just the listed ships, so anything is affordable.
const duel = (a: string[], b: string[]) => newGame(defs, { A: a, B: b }, { turn: 23 });

test('battery text: guns, calibre and weight, tolerating the typos in the sheets', () => {
  assert.deepEqual(parseBattery('9 * 16" (UH)', 'U'), { guns: 9, calibre: 16, pen: 'UH', short: false, reach: 3 });
  assert.deepEqual(parseBattery('8 * 16 (VH)', 'L'), { guns: 8, calibre: 16, pen: 'VH', short: false, reach: 3 });
  assert.deepEqual(parseBattery('6 * 8 " (M)', 'M'), { guns: 6, calibre: 8, pen: 'M', short: false, reach: 3 });
  assert.deepEqual(parseBattery('4 * 4.7"(VL)', 'S', 'sec'), { guns: 4, calibre: 4.7, pen: 'VL', short: true, reach: 1 });
  assert.equal(parseBattery('', 'S', 'sec'), null);
  assert.throws(() => parseBattery('lots of guns', 'L'), /battery "lots of guns"/);
});

test('torpedo text: P, S and C launchers with tube counts', () => {
  assert.deepEqual(parseTorpedoes('10C', false).map((m) => [m.side, m.tubes]), [['C', 10]]);
  assert.deepEqual(parseTorpedoes('4P, 4C, 4S', false).map((m) => [m.side, m.tubes]), [['P', 4], ['C', 4], ['S', 4]]);
  assert.deepEqual(parseTorpedoes('6P, 6S', false).map((m) => [m.side, m.tubes]), [['P', 6], ['S', 6]]);
  assert.deepEqual(parseTorpedoes('', false), []);
  assert.throws(() => parseTorpedoes('10Q', false), /torpedoes "10Q"/);
});

test('armour: letters kept, NONE kept, IJN numbers on the provisional letter scale', () => {
  assert.equal(sheetArmour('VH'), 'VH');
  assert.equal(sheetArmour('NONE'), 'NONE');
  assert.equal(sheetArmour('6'), 'VH'); // Yamato ~ Iowa
  assert.equal(sheetArmour('1'), 'NONE'); // IJN destroyers ~ US destroyers
});

test('every ship on both sheets maps, ids are unique, and each side fields a 60-card deck', () => {
  assert.equal(new Set(defs.map((d) => d.id)).size, defs.length);
  assert.equal(factionFleet(usn).length, 60);
  assert.equal(factionFleet(ijn).length, 60);
  assert.ok(defs.filter((d) => d.fac === 'Allied').every((d) => d.id.startsWith('usn-')));
  assert.equal(byName('Iowa').kind, 'BB'); assert.equal(byName('Baltimore').kind, 'CA'); assert.equal(byName('Fletcher').kind, 'DD');
  assert.equal(byName('Agano').sec, null, 'secondary range letter with no guns = no secondary');
});

test('NONE armour takes one more point than VL', () => {
  const fletcher = byName('Fletcher');
  assert.equal(fletcher.arm, 'NONE');
  assert.equal(damage(byName('Clemson').main!, fletcher).dmg, 3 + 0); // 4" VL vs NONE: base 3, +0
  assert.equal(damage(byName('Iowa').main!, fletcher).dmg, 7 + 5); // 16" UH vs NONE
});

test('all eight specials carry their ability', () => {
  const tags = (n: string) => byName(n, true).abilities.map((a) => a.kind);
  assert.deepEqual(tags('Texas'), ['flood-tanks']);
  assert.deepEqual(tags('Helena'), ['fire-everything']);
  assert.deepEqual(tags('Kidd'), ['torpedo-dodge']);
  assert.deepEqual(tags('Washington'), ['main-bonus']);
  assert.deepEqual(tags('Yudachi'), ['luck-vampire', 'reload']);
  assert.deepEqual(tags('Kitakami'), ['fast-torpedoes']);
  assert.deepEqual(tags('Musashi'), ['torpedo-armour']);
  assert.deepEqual(tags('Takao'), ['born-survivor', 'reload']);
  assert.deepEqual(tags('Fubuki'), ['reload']);
});

test('C launcher: may fire in the same turn as a side launcher; P and S stay one a turn', () => {
  const sims = byName('Sims').id;
  let s = run(duel([sims], [byName('Yamato').id]), [{ t: 'play', id: sims }, end, end]);
  const u = uidOf(s, sims);
  s = run(s, [{ t: 'activate', uid: u }, { t: 'torp', uid: u, mount: 0 }]); // port
  assert.deepEqual(legal(s).filter((a) => a.t === 'torp'), [{ t: 'torp', uid: u, mount: 1 }], 'centreline still free, starboard not');
  s = run(s, [{ t: 'torp', uid: u, mount: 1 }]);
  assert.ok(!legal(s).some((a) => a.t === 'torp'));
});

test('Can Reload Torps: each launcher fires twice; Takao reloads 4 tubes a side', () => {
  const fubuki = byName('Fubuki').id;
  let s = run(duel([byName('Iowa').id], [fubuki]), [end, { t: 'play', id: fubuki }, end]);
  const u = uidOf(s, fubuki);
  s = run(s, [end, { t: 'activate', uid: u }, { t: 'torp', uid: u, mount: 0 }, end, end, { t: 'activate', uid: u }]);
  assert.equal(legal(s).filter((a) => a.t === 'torp').length, 1, 'reload ready');
  s = run(s, [{ t: 'torp', uid: u, mount: 0 }, end, end, { t: 'activate', uid: u }]);
  assert.equal(legal(s).filter((a) => a.t === 'torp').length, 0, 'empty after the reload');
  const takao = byName('Takao', true);
  assert.deepEqual(takao.mounts.map((m) => [m.side, m.tubes, m.reload]), [['P', 8, 4], ['S', 8, 4]]);
});

test('Washington: +2 damage on every main battery hit', () => {
  const w = byName('Washington', true), nc = byName('North Carolina');
  const target = byName('Nagato');
  assert.equal(damage(w.main!, target, w).dmg, damage(nc.main!, target, nc).dmg + 2);
  assert.equal(damage(w.sec!, target, w, 'sec').dmg, damage(nc.sec!, target, nc, 'sec').dmg);
});

test('Musashi: torpedo hits do 1 less; Kidd: the first torpedo that would hit misses', () => {
  const fletcher = byName('Fletcher').id, musashi = byName('Musashi', true).id;
  let s = run(duel([fletcher], [musashi]), [{ t: 'play', id: fletcher }, end, { t: 'play', id: musashi }, end]);
  // Musashi sits in B Long (band 3); bring Fletcher to B Short (band 2), launch at band 3.
  const f = uidOf(s, fletcher);
  s = run(s, [{ t: 'activate', uid: f }, { t: 'move', uid: f, to: 2 }]);
  const hit = apply(s, { t: 'torp', uid: f, mount: 0 }, scriptedDice([1, 4, 1, 4, 1, 4]));
  const dmg = hit.events.filter((e) => e.e === 'torpHit').map((e) => (e as any).dmg);
  assert.deepEqual(dmg, [3, 3, 3], 'd6 of 4 minus 1');

  const kidd = byName('Kidd', true).id, yudachi = byName('Yudachi', true).id;
  let k = run(duel([kidd], [yudachi]), [end, { t: 'play', id: yudachi }, end]);
  k = run(k, [{ t: 'play', id: kidd }, end]);
  const y = uidOf(k, yudachi);
  k = run(k, [{ t: 'activate', uid: y }, { t: 'move', uid: y, to: 1 }]);
  const r = apply(k, { t: 'torp', uid: y, mount: 0 }, scriptedDice([1, 4, 1, 4]));
  assert.deepEqual(r.events.filter((e) => e.e === 'torpHit' || e.e === 'evaded').map((e) => e.e), ['evaded', 'torpHit']);
});

test('Takao (special): the first time she would sink she stays afloat on 1 health', () => {
  const iowa = byName('Iowa').id, takao = byName('Takao', true).id;
  let s = run(duel([iowa], [takao]), [{ t: 'play', id: iowa }, end, { t: 'play', id: takao }, end]);
  const fire = () => ({ t: 'fire', uid: uidOf(s, iowa), weapon: 'main', target: uidOf(s, takao) } as Action);
  s = run(s, [{ t: 'activate', uid: uidOf(s, iowa) }, fire()]);
  assert.equal(s.units.find((u) => u.id === takao)!.hp, 1);
  s = run(s, [end, end, { t: 'activate', uid: uidOf(s, iowa) }, fire()]);
  assert.ok(!s.units.some((u) => u.id === takao), 'only once');
});

test('Yudachi: in the round after a friendly ship sank she cannot drop below 1 health', () => {
  const iowa = byName('Iowa').id, yudachi = byName('Yudachi', true).id, minekaze = byName('Minekaze').id;
  let s = run(duel([iowa], [minekaze, yudachi]), [{ t: 'play', id: iowa }, end, { t: 'play', id: minekaze }, { t: 'play', id: yudachi }, end]);
  const i = uidOf(s, iowa), y = uidOf(s, yudachi);
  const shoot = (st: State, target: string) => run(st, [{ t: 'activate', uid: i }, { t: 'fire', uid: i, weapon: 'main', target }]);
  s = run(shoot(s, uidOf(s, minekaze)), [end, end]); // Minekaze sinks on A's turn
  s = shoot(s, y);
  assert.equal(s.units.find((u) => u.uid === y)!.hp, 1, 'protected: the sinking was last round');
  s = shoot(run(s, [end, end]), y);
  assert.ok(!s.units.some((u) => u.uid === y), 'protection gone a round later');
});

test('Kitakami: Type 93 torpedoes cover 2 bands a turn', () => {
  const k = byName('Kitakami', true).id, iowa = byName('Iowa').id;
  let s = run(duel([k], [iowa]), [{ t: 'play', id: k }, end, { t: 'play', id: iowa }, end]);
  const u = uidOf(s, k);
  // Kitakami in A Long (band 0), Iowa in B Long (band 3). Move to A Short (1); salvo enters 2 then 3 at once.
  s = run(s, [{ t: 'activate', uid: u }, { t: 'move', uid: u, to: 1 }]);
  const r = apply(s, { t: 'torp', uid: u, mount: 0 }, scriptedDice(Array(20).fill(6)));
  assert.ok(r.events.some((e) => e.e === 'evaded'), 'reached the Iowa in band 3 on launch');
});

// Card renders for the sheet ships (scripts/tct-render-sheet-cards.py), so the game shows a card, not the text stand-in.
test('every ship on an imported faction sheet has a card render the game can load', () => {
  const dir = 'src/data/cards/factions';
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    for (const d of factionDefs(JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')))) {
      assert.equal(d.art, true, `${d.id} should use its render`);
      for (const p of [`public/images/cards/render/${d.id}.webp`, `public/images/cards/render/sm/${d.id}.webp`]) assert.ok(fs.existsSync(p), `missing ${p}`);
    }
  }
});
