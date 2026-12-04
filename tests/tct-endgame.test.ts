import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tally, EMPTY_TALLY, summary, feedbackDetails, canSendFeedback } from '../src/lib/tct/endgame.ts';

const s = (units: { uid: string; id: string; side: 'A' | 'B'; hp: number }[], turn = 9) => ({
  turn, defs: { iowa: { name: 'USS Iowa' }, belfast: { name: 'HMS Belfast' }, bismarck: { name: 'Bismarck' } },
  units,
}) as any;

test('a gun kill is credited to the ship that fired the last hit', () => {
  const t = tally(EMPTY_TALLY, [
    { e: 'hit', uid: 'u1', target: 'u9', weapon: 'main', dmg: 5, base: 5, mod: 0 },
    { e: 'sunk', uid: 'u9' },
  ] as any, { u9: { id: 'bismarck', side: 'B' }, u1: { id: 'iowa', side: 'A' }, u2: { id: 'belfast', side: 'A' } });
  assert.deepEqual(t.kills, { u1: ['bismarck'] });
  assert.deepEqual(t.by.u1, { side: 'A', id: 'iowa' });
});

test('a torpedo kill is credited to the ship that launched the salvo, even turns later', () => {
  let t = tally(EMPTY_TALLY, [{ e: 'launched', uid: 'u2', count: 2, salvo: 's1' }] as any, {});
  t = tally(t, [{ e: 'torpHit', target: 'u9', dmg: 3, salvo: 's1' }, { e: 'sunk', uid: 'u9' }] as any, { u9: { id: 'bismarck', side: 'B' }, u1: { id: 'iowa', side: 'A' }, u2: { id: 'belfast', side: 'A' } });
  assert.deepEqual(t.kills, { u2: ['bismarck'] });
});

test('tally never mutates the previous tally', () => {
  const t0 = tally(EMPTY_TALLY, [{ e: 'hit', uid: 'u1', target: 'u9', weapon: 'main', dmg: 9, base: 9, mod: 0 }, { e: 'sunk', uid: 'u9' }] as any, { u9: { id: 'bismarck', side: 'B' }, u1: { id: 'iowa', side: 'A' }, u2: { id: 'belfast', side: 'A' } });
  tally(t0, [{ e: 'hit', uid: 'u1', target: 'u8', weapon: 'main', dmg: 9, base: 9, mod: 0 }, { e: 'sunk', uid: 'u8' }] as any, { u8: { id: 'bismarck', side: 'B' }, u1: { id: 'iowa', side: 'A' } });
  assert.deepEqual(t0.kills.u1, ['bismarck']);
});

test('summary: enemy ships sunk, turns each, MVP is the own ship with most kills, survivors listed', () => {
  const st = s([{ uid: 'u1', id: 'iowa', side: 'A', hp: 4 }, { uid: 'u3', id: 'belfast', side: 'A', hp: 2 }], 9);
  const sum = summary(st, { kills: { u1: ['bismarck', 'x'], u3: ['y'], u9: ['belfast'] }, by: { u1: { side: 'A', id: 'iowa' }, u3: { side: 'A', id: 'belfast' }, u9: { side: 'B', id: 'bismarck' } }, launcher: {} });
  assert.equal(sum.sunk, 3);
  assert.equal(sum.lost, 1);
  assert.equal(sum.turns, 5);
  assert.deepEqual(sum.mvp, { name: 'USS Iowa', kills: 2 });
  assert.deepEqual(sum.afloat, ['u1', 'u3']);
});

test('summary: no MVP when no own ship sank anything (a win by holding the Long)', () => {
  assert.equal(summary(s([]), EMPTY_TALLY).mvp, null);
});

test('feedback details carry the answers plus the game context, never an email', () => {
  const d = feedbackDetails({ fun: 4, confusing: ['rules', 'next'], buy: 'maybe', text: '  more ships  ' }, { side: 'Allied', won: true, turns: 6, tutorial: true });
  assert.deepEqual(d, { fun: 4, confusing: 'rules,next', buy: 'maybe', text: 'more ships', side: 'Allied', result: 'win', turns: 6, tutorial: true });
  assert.ok(!('email' in d));
});

test('feedback leaves out unanswered questions and caps the free text', () => {
  const d = feedbackDetails({ fun: 0, confusing: [], buy: null, text: 'x'.repeat(900) }, { side: 'Axis', won: false, turns: 3, tutorial: false });
  assert.equal(d.text.toString().length, 280);
  assert.ok(!('fun' in d) && !('buy' in d) && !('confusing' in d));
  assert.equal(d.result, 'loss');
});

test('Send needs at least one answer', () => {
  assert.equal(canSendFeedback({ fun: 0, confusing: [], buy: null, text: '  ' }), false);
  assert.equal(canSendFeedback({ fun: 0, confusing: ['nothing'], buy: null, text: '' }), true);
  assert.equal(canSendFeedback({ fun: 5, confusing: [], buy: null, text: '' }), true);
});

test('the MVP keeps its name after it was sunk itself', () => {
  const sum = summary(s([]), { kills: { u1: ['bismarck'] }, by: { u1: { side: 'A', id: 'iowa' } }, launcher: {} });
  assert.deepEqual(sum.mvp, { name: 'USS Iowa', kills: 1 });
});

test('a torpedo kill still counts when the launcher sank before its salvo hit', () => {
  let t = tally(EMPTY_TALLY, [{ e: 'launched', uid: 'u2', count: 1, salvo: 's1' }] as any, { u2: { id: 'belfast', side: 'A' } });
  t = tally(t, [{ e: 'hit', uid: 'u9', target: 'u2', weapon: 'main', dmg: 99, base: 99, mod: 0 }, { e: 'sunk', uid: 'u2' }] as any, { u2: { id: 'belfast', side: 'A' }, u9: { id: 'bismarck', side: 'B' } });
  t = tally(t, [{ e: 'torpHit', target: 'u9', dmg: 9, salvo: 's1' }, { e: 'sunk', uid: 'u9' }] as any, { u9: { id: 'bismarck', side: 'B' } });
  assert.deepEqual(t.kills.u2, ['bismarck']);
});

// Max, 2026-12-04: a player who skips the feedback step still gets the wishlist step.
test('end panel steps: feedback, sent or skipped, leads to the wishlist; the wishlist ends it', async () => {
  const { nextEndStep } = await import('../src/lib/tct/endgame.ts');
  assert.equal(nextEndStep('feedback', 'sent'), 'wishlist');
  assert.equal(nextEndStep('feedback', 'skip'), 'wishlist');
  assert.equal(nextEndStep('wishlist', 'done'), 'done');
  assert.equal(nextEndStep('done', 'skip'), 'done');
});
