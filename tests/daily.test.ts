import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickDaily } from '../src/lib/daily.ts';

const cards = Array.from({ length: 10 }, (_, i) => ({ order: i + 1 }));

test('day 1 is 2026-04-19 UTC and the number counts up by UTC day', () => {
  assert.equal(pickDaily(cards, new Date('2026-04-19T00:00:00Z')).number, 1);
  assert.equal(pickDaily(cards, new Date('2026-04-19T23:59:59Z')).number, 1);
  assert.equal(pickDaily(cards, new Date('2026-04-20T00:00:00Z')).number, 2);
  // The audit saw BZ #230 on 2026-12-04.
  assert.equal(pickDaily(cards, new Date('2026-12-04T09:00:00Z')).number, 230);
});

test('the card rotates through the list and wraps', () => {
  assert.equal(pickDaily(cards, new Date('2026-04-19T12:00:00Z')).today, cards[0]);
  assert.equal(pickDaily(cards, new Date('2026-04-29T12:00:00Z')).today, cards[0]);
  assert.equal(pickDaily(cards, new Date('2026-04-20T12:00:00Z')).today, cards[1]);
});

test('the same moment always gives the same archive (no randomness, so server and browser agree)', () => {
  const t = new Date('2026-12-04T09:00:00Z');
  assert.deepEqual(pickDaily(cards, t).archive, pickDaily(cards, t).archive);
});

test('the archive is 3 distinct cards, never today\'s', () => {
  for (let d = 0; d < 30; d++) {
    const r = pickDaily(cards, new Date(Date.UTC(2026, 3, 19 + d, 12)));
    assert.equal(r.archive.length, 3);
    assert.equal(new Set(r.archive).size, 3);
    assert.ok(!r.archive.includes(r.today));
  }
});
