import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toShipDef } from '../src/lib/tct/units.ts';
import { apply, legal, scriptedDice, type GameEvent } from '../src/lib/tct/engine.ts';
import { STEPS, DICE, tutorialStart, sameAction } from '../src/lib/tct/tutorial.ts';
import { linesFor, resolvePersona } from '../src/lib/tct/persona.ts';

const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
const lines = JSON.parse(fs.readFileSync('src/data/cards/play-lines.json', 'utf8'));

test('the tutorial plays start to end through the real engine with its scripted dice', () => {
  const rng = scriptedDice(DICE);
  let s = tutorialStart(defs);
  const events: GameEvent[] = [];
  for (const step of STEPS) {
    if (step.you) {
      assert.equal(s.active, 'A', `step ${step.line} is the player's`);
      assert.ok(legal(s).some((a) => sameAction(a, step.you!)), `step ${step.line} action is legal`);
      const r = apply(s, step.you, rng); s = r.state; events.push(...r.events);
    }
    for (const a of step.admiral ?? []) { const r = apply(s, a, rng); s = r.state; events.push(...r.events); }
  }
  assert.throws(() => rng(), /ran out/); // every scripted die was used, none missing
  const kinds = events.map((e) => e.e);
  for (const k of ['played', 'moved', 'hit', 'launched', 'evaded', 'sunk']) assert.ok(kinds.includes(k as any), `teaches ${k}`);
  assert.equal(s.winner, undefined); // the battle carries on as free play
  assert.equal(s.active, 'A');
  assert.deepEqual(s.units.map((u) => `${u.id}:${u.hp}`).sort(), ['bismarck:14', 'hms-belfast:8', 'prinz-eugen:8', 'uss-fletcher:2', 'uss-iowa:15']);
});

test('every tutorial step has a line, written without em dashes', () => {
  const ids = new Set(lines.map((l: any) => l.id));
  for (const s of STEPS) assert.ok(ids.has(s.line), s.line);
  for (const l of lines) assert.ok(!/[—]/.test(l.admiral + (l.drach ?? '')), l.id);
});

test('persona: production is always the Admiral; Drach lines show only in dev/preview and carry the pending label', () => {
  assert.equal(resolvePersona('Drach', 'production'), 'Admiral');
  assert.equal(resolvePersona(undefined, 'preview'), 'Admiral');
  assert.equal(resolvePersona('Drach', 'preview'), 'Drach');
  const admiral = linesFor('Admiral', lines);
  assert.ok(Object.values(admiral).every((l) => !l.pending && l.speaker === 'The Admiral'));
  const drach = linesFor('Drach', lines);
  assert.equal(drach.intro.pending, true);
  assert.equal(drach.resources.speaker, 'The Admiral'); // no Drach text written: falls back to neutral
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

test('persona display strings: production title is the Admiral, preview Drach reads "Play with Drachinifel"', async () => {
  const { WHO } = await import('../src/lib/tct/persona.ts');
  assert.equal(WHO[resolvePersona('Drach', 'production')].title, 'Play vs the Admiral');
  assert.equal(WHO[resolvePersona('Drach', 'preview')].title, 'Play with Drachinifel');
  assert.equal(WHO.Drach.speaker, 'Drach');
  assert.equal(WHO.Admiral.speaker, 'The Admiral');
  for (const w of Object.values(WHO)) for (const v of Object.values(w)) assert.ok(!/[—]/.test(String(v)));
});
