import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef } from '../src/lib/tct/units.ts';
import { apply, legal, scriptedDice, type GameEvent } from '../src/lib/tct/engine.ts';
import { MISSIONS, mission, sameAction } from '../src/lib/tct/tutorial.ts';
import { linesFor, resolvePersona, WHO } from '../src/lib/tct/persona.ts';
import { botAction } from '../src/lib/tct/bot.ts';
import { seeded } from '../src/lib/tct/engine.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
const lines = JSON.parse(fs.readFileSync('src/data/cards/play-lines.json', 'utf8'));
const byId = Object.fromEntries(lines.map((l: any) => [l.id, l]));

// Replays a scripted mission through the real engine. Before each step, every "N resources" the line claims must
// equal what the engine gives the player at that moment.
function replay(id: 1 | 2) {
  const m = mission(id);
  const rng = scriptedDice(m.dice);
  let s = m.start(defs);
  const events: GameEvent[] = [];
  for (const step of m.steps) {
    for (const [, n] of byId[step.line].admiral.matchAll(/(\d+) resources/g)) assert.equal(Number(n), s.resources, `${step.line}: says ${n} resources`);
    if (step.you) {
      assert.equal(s.active, 'A', `${step.line} is the player's`);
      assert.ok(legal(s).some((a) => sameAction(a, step.you!)), `${step.line}: action is legal`);
      const r = apply(s, step.you, rng); s = r.state; events.push(...r.events);
    }
    for (const a of step.admiral ?? []) { const r = apply(s, a, rng); s = r.state; events.push(...r.events); }
  }
  assert.throws(() => rng(), /ran out/); // every scripted die was used
  return { s, kinds: events.map((e) => e.e) };
}

test('mission 1 (deploy and fire) replays through the engine to a guaranteed win', () => {
  const { s, kinds } = replay(1);
  assert.deepEqual(s.winner, { side: 'A', how: 'annihilation' });
  for (const k of ['played', 'activated', 'hit', 'sunk', 'win']) assert.ok(kinds.includes(k as any), `teaches ${k}`);
});

test('mission 2 (close the range) replays through the engine to a guaranteed win', () => {
  const { s, kinds } = replay(2);
  assert.deepEqual(s.winner, { side: 'A', how: 'annihilation' });
  for (const k of ['activated', 'moved', 'launched', 'torpHit', 'sunk']) assert.ok(kinds.includes(k as any), `teaches ${k}`);
});

test('mission 3 is the full Quickstart, you move first with 3 resources, and the Cadet bot can finish it', () => {
  const m = mission(3);
  let s = m.start(defs);
  assert.equal(m.free, true);
  assert.equal(s.resources, 3);
  assert.equal(s.active, 'A');
  assert.match(byId[m.intro!].admiral, /hold my Long/);
  const rng = seeded(7);
  for (let i = 0; i < 2000 && !s.winner; i++) s = apply(s, botAction(s, 'cadet'), rng).state;
  assert.ok(s.winner, 'the battle ends');
});

test('every mission line exists, has at most 12 words and no em dashes; Drach lines are pending until approved', () => {
  const ids = MISSIONS.flatMap((m) => [...m.steps.map((x) => x.line), m.done, ...(m.intro ? [m.intro] : [])]);
  for (const id of ids) assert.ok(byId[id], id);
  for (const l of lines) {
    for (const t of [l.admiral, l.drach].filter(Boolean)) {
      assert.ok(t.split(/\s+/).length <= 12, `${l.id}: "${t}" is over 12 words`);
      assert.ok(!/[\u2014]/.test(t), l.id);
    }
    if (l.drach) assert.equal(l.drachApprovedBy, null, `${l.id}: approval is recorded by hand, not by this PR`);
  }
});

test('mission lines match the current rules: start at 3, +1 a turn, 3+ to hit, evade on 4+ for speed 7', async () => {
  const { RULES } = await import('../src/lib/tct/rules.config.ts');
  assert.equal(RULES.STARTING_RESOURCES, 3);
  assert.equal(RULES.GUN_HIT_ON, 3);
  assert.equal(RULES.EVADE(7), 4);
  assert.match(byId['m1-fire'].admiral, /3 or more hits/);
  assert.match(byId['m2-torp'].admiral, /4 or more/);
  assert.equal(RULES.MOVE_BANDS(7), 2);
  assert.match(byId['m2-move'].admiral, /two bands/);
  const all = lines.map((l: any) => l.admiral + ' ' + (l.drach ?? '')).join(' ');
  assert.ok(!/skip turns|turn 1 and 2|turns 1 and 2/i.test(all), 'no stale start-at-1 copy');
});

test('persona: DRACH_PERSONA=Drach turns Drach on in every env (production included); anything else is the Admiral', () => {
  assert.equal(resolvePersona('Drach', 'production'), 'Drach');
  assert.equal(resolvePersona(undefined, 'production'), 'Admiral');
  assert.equal(resolvePersona('Admiral', 'production'), 'Admiral');
  assert.equal(resolvePersona('drach', 'production'), 'Admiral'); // kill switch: exact value only
  assert.equal(resolvePersona(undefined, 'preview'), 'Admiral');
  assert.equal(resolvePersona('Drach', 'preview'), 'Drach');
  const admiral = linesFor('Admiral', lines);
  assert.ok(Object.values(admiral).every((l) => !l.pending && l.speaker === 'The Admiral'));
  const drach = linesFor('Drach', lines);
  // Unapproved Drach lines fall back to the neutral line, with no pending badge.
  assert.equal(drach['m1-intro'].pending, false);
  assert.equal(drach['m1-intro'].text, lines.find((l) => l.id === 'm1-intro')!.admiral);
  const approved = linesFor('Drach', lines.map((l) => l.id === 'm1-intro' ? { ...l, drachApprovedBy: 'Drach' } : l));
  assert.equal(approved['m1-intro'].speaker, 'Drach');
  assert.ok(!Object.values(drach).some((l) => l.pending));
  assert.equal(drach['m1-play'].speaker, 'The Admiral'); // no Drach text written: neutral, shown as a hint
});

test('Drach logo: only the persona config holds its path, and it shows only in Drach mode', () => {
  assert.match(WHO[resolvePersona('Drach', 'production')].logo ?? '', /^\/images\/cards\/drach-logo/);
  assert.equal(WHO[resolvePersona(undefined, 'production')].logo, null);
  assert.equal(WHO[resolvePersona(undefined, 'preview')].logo, null);
  assert.match(WHO[resolvePersona('Drach', 'preview')].logo ?? '', /^\/images\/cards\/drach-logo/);
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  const files = [...walk('src/components/tct'), ...walk('src/lib/tct'), 'src/pages/tin-cans-and-titans/play.astro'];
  const holders = files.filter((f) => /drach-logo/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(holders, ['src/lib/tct/persona.ts']);
});

test('opponent names come only from persona.ts: no hard-coded "Admiral" or "Drach" in UI text', () => {
  const files = ['src/components/tct/PlayGame.tsx', 'src/components/tct/PersonaBadge.tsx', 'src/lib/tct/describe.ts', 'src/pages/tin-cans-and-titans/play.astro'];
  for (const f of files) {
    const code = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
      .replace(/'(Admiral|Drach)'/g, ''); // bare Persona ids are code, not shown text
    const hit = code.match(/['"`>][^'"`<{}\n]*\b(Admiral|Drach)\w*/);
    assert.ok(!hit, `${f}: ${hit?.[0]}`);
  }
});

test('persona display strings: Drach mode reads "Play vs Drachinifel", fallback reads "Play vs the Admiral"', async () => {
  const { WHO } = await import('../src/lib/tct/persona.ts');
  assert.equal(WHO[resolvePersona('Drach', 'production')].title, 'Play vs Drachinifel');
  assert.equal(WHO[resolvePersona(undefined, 'production')].title, 'Play vs the Admiral');
  assert.equal(WHO.Drach.vs, 'vs Drach');
  assert.equal(WHO.Drach.speaker, 'Drach');
  assert.equal(WHO.Admiral.speaker, 'The Admiral');
  for (const w of Object.values(WHO)) for (const v of Object.values(w)) assert.ok(!/[—]/.test(String(v)));
});
