import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SPRINGS, spring, step, springLinear, tiltFromPoint, layerShift } from '../src/scripts/spring.ts';

const run = (k: number, c: number, sec: number) => {
  const s = spring(0, k, c);
  s.t = 1;
  let peak = 0;
  for (let t = 0; t < sec; t += 1 / 240) { step(s, 1 / 240); peak = Math.max(peak, s.x); }
  return { s, peak };
};

test('springs keep the reference stiffness and damping pairs', () => {
  assert.deepEqual(SPRINGS, { roll: [380, 24], tilt: [220, 18], glare: [300, 26] });
});

test('the tilt spring lands on its target with one small overshoot', () => {
  const { s, peak } = run(...SPRINGS.tilt, 2);
  assert.ok(Math.abs(s.x - 1) < 1e-3, `settled at ${s.x}`);
  assert.ok(peak > 1 && peak < 1.25, `peak ${peak}`);
});

test('springLinear turns a spring into a CSS linear() easing from 0 to 1', () => {
  const { easing, ms } = springLinear(...SPRINGS.roll);
  const pts = easing.slice(7, -1).split(',').map(Number);
  assert.equal(pts[0], 0);
  assert.equal(pts.at(-1), 1);
  assert.ok(Math.max(...pts) > 1, 'keeps the overshoot');
  assert.ok(ms > 300 && ms < 1200, `duration ${ms}`);
});

test('the roll easing in global.css is the one the roll spring produces', () => {
  const css = fs.readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const { easing, ms } = springLinear(...SPRINGS.roll);
  assert.ok(css.includes(`--spring-roll: ${easing};`), 'regenerate --spring-roll from springLinear(380, 24)');
  assert.ok(css.includes(`--spring-roll-duration: ${ms}ms;`));
});

test('tiltFromPoint leans the card toward the pointer, peak at the edges', () => {
  const r = { left: 0, top: 0, width: 200, height: 100 };
  assert.deepEqual(tiltFromPoint(200, 0, r, 14), { rx: 7, ry: 7, gx: 100, gy: 0 });
  assert.deepEqual(tiltFromPoint(100, 50, r, 14), { rx: 0, ry: 0, gx: 50, gy: 50 });
  assert.deepEqual(tiltFromPoint(-50, 500, r, 14), { rx: -7, ry: -7, gx: 0, gy: 100 });
});

test('deeper layers slide further against the tilt', () => {
  assert.deepEqual(layerShift(0, 14, 14, 18, 1), { x: 18, y: 0 });
  assert.deepEqual(layerShift(7, 0, 14, 18, 0.5), { x: 0, y: -4.5 });
});
