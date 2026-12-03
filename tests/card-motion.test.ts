import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revealDelay } from '../src/scripts/card-motion.ts';

test('cards revealed together stagger by a fixed step', () => {
  assert.deepEqual([0, 1, 2].map(revealDelay), [0, 50, 100]);
});

test('the stagger is capped so a long row never waits', () => {
  assert.equal(revealDelay(40), 300);
});
