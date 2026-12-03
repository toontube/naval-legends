import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextSheen, tiltFromPointer } from '../src/scripts/hero-fan.ts';

test('the ambient sheen visits one card at a time, in turn', () => {
  assert.deepEqual([-1, 0, 1, 2].map((i) => nextSheen(i, 3, 0).index), [0, 1, 2, 0]);
});

test('the ambient sheen waits 6 to 8 seconds', () => {
  assert.equal(nextSheen(0, 3, 0).delay, 6000);
  assert.equal(nextSheen(0, 3, 0.999999).delay, 8000);
});

test('the fan leans toward the cursor, centred at rest', () => {
  const rect = { left: 100, top: 100, width: 200, height: 100 };
  assert.deepEqual(tiltFromPointer(200, 150, rect), { px: 0, py: 0 });
  assert.deepEqual(tiltFromPointer(300, 100, rect), { px: 1, py: -1 });
});

test('a cursor far outside the fan is clamped to a full lean', () => {
  const rect = { left: 0, top: 0, width: 100, height: 100 };
  assert.deepEqual(tiltFromPointer(-900, 900, rect), { px: -1, py: 1 });
});
