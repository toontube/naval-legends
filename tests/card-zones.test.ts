import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZONES, LAYERS, inset, ANATOMY } from '../src/lib/card-zones.ts';

test('inset() turns a % box into a clip-path inset', () => {
  assert.equal(inset({ x: 3, y: 2, w: 16, h: 12 }), 'inset(2% 81% 86% 3%)');
});

test('depth layers stack back into the whole card with overlap at every seam', () => {
  const ys = [...LAYERS].sort((a, b) => a.box.y - b.box.y);
  assert.equal(ys[0].box.y, 0);
  assert.equal(ys.at(-1)!.box.y + ys.at(-1)!.box.h, 100);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i].box.y <= ys[i - 1].box.y + ys[i - 1].box.h - 1.5, `seam ${i} overlaps`);
  for (const l of LAYERS) assert.deepEqual([l.box.x, l.box.w], [0, 100]);
});

test('anatomy A-E point at real zones inside the card', () => {
  assert.deepEqual(ANATOMY.map((a) => a.key), ['A', 'B', 'C', 'D', 'E']);
  for (const { zone } of ANATOMY) {
    const z = ZONES[zone];
    assert.ok(z.x >= 0 && z.y >= 0 && z.x + z.w <= 100 && z.y + z.h <= 100, zone);
  }
});

test('a tap on the card cycles A to E, then clears', async () => {
  const { nextZone } = await import('../src/scripts/anatomy.ts');
  assert.deepEqual([-1, 0, 3, 4].map((i) => nextZone(i, 5)), [0, 1, 4, -1]);
});
