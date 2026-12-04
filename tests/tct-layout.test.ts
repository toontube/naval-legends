import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableLayout, fitRow, GAP, CARD_RATIO } from '../src/lib/tct/layout.ts';

const fits = (vw: number, vh: number) => {
  const t = tableLayout(vw, vh);
  const n = t.cols ? 1 : 4;
  return t.topH + t.bottomH + n * t.bandH + (n - 1) * GAP + 2 * GAP <= vh;
};
const handH = (t: ReturnType<typeof tableLayout>) => Math.round(t.handW * CARD_RATIO);
// The printed card is 63:88 (poker size, same as the 480x670 card art). Every card on the table keeps it to 1px.
const ratioOk = (w: number, h: number) => Math.abs(w * 88 / 63 - h) <= 1;

test('CARD_RATIO is the printed card, 63:88', () => {
  assert.ok(Math.abs(CARD_RATIO - 88 / 63) < 1e-9);
});

test('phone 390x664: one screen, no scroll, four stacked rows', () => {
  const t = tableLayout(390, 664);
  assert.equal(t.compact, true);
  assert.equal(t.cols, false);
  assert.ok(fits(390, 664));
  assert.ok(t.unitH >= 90, `board card ${t.unitW}x${t.unitH}`);
  assert.ok(t.handW >= 84);
  assert.equal(t.inspectW, 273);
});

// UX pass 4b (Max, 2026-12-04): the line of range must read as a line. Landscape: four columns side by side,
// Your Long | Your Short | Enemy Short | Enemy Long, each the full board height, ships stacked inside.
test('desktop 1440x779: four full-height columns, a table card is at least 200px tall, one screen', () => {
  const t = tableLayout(1440, 779);
  assert.equal(t.compact, false);
  assert.equal(t.cols, true);
  assert.ok(fits(1440, 779));
  assert.ok(t.unitH >= 200, `board card ${t.unitW}x${t.unitH}`);
  assert.ok(2 * t.unitH + t.headH <= t.bandH, 'two whole cards stack in a column under its header');
  assert.ok(t.unitW + 4 <= t.colW, `card ${t.unitW} in column ${t.colW}`);
});

test('portrait screens keep four stacked rows', () => {
  assert.equal(tableLayout(768, 1024).cols, false);
  assert.equal(tableLayout(390, 844).cols, false);
  assert.equal(tableLayout(1920, 1080).cols, true);
});

for (const [w, h] of [[390, 664], [390, 844], [768, 1024], [1280, 720], [1440, 779], [1700, 900], [1920, 1080], [2560, 1440]]) {
  test(`board and hand cards ${w}x${h} keep the printed 63:88 ratio`, () => {
    const t = tableLayout(w, h);
    assert.ok(ratioOk(t.unitW, t.unitH), `board ${t.unitW}x${t.unitH}`);
    assert.ok(ratioOk(t.handW, t.handPeek), `hand ${t.handW}x${t.handPeek}`);
  });
  test(`board card ${w}x${h}: sits under the label strip, inside its band`, () => {
    const t = tableLayout(w, h);
    assert.ok(t.headH >= 16 && t.unitH + t.headH <= t.bandH, `card ${t.unitH} + head ${t.headH} in band ${t.bandH}`);
  });
}

// Every hand card shows the whole printed card at rest (name, cost AND the stat row at its foot), never cut by the
// screen edge: the bottom bar is at least one full hand card tall.
for (const [w, h] of [[390, 664], [390, 844], [1440, 779], [1920, 1080]]) {
  test(`hand ${w}x${h}: the whole hand card is visible at rest`, () => {
    const t = tableLayout(w, h);
    assert.ok(t.bottomH >= handH(t), `hand card ${t.handW}x${handH(t)} in bar ${t.bottomH}`);
    assert.ok(t.handW >= (t.compact ? 80 : 110), `hand ${t.handW}`);
  });
}

test('band height depends on the viewport only, never on how many ships are in it (no layout jump)', () => {
  for (const [w, h] of [[390, 664], [768, 1024], [1440, 779], [2560, 1440]]) {
    assert.ok(fits(w, h), `${w}x${h}`);
    assert.deepEqual(tableLayout(w, h), tableLayout(w, h));
  }
});

test('fitRow overlaps cards only when they do not fit, and then exactly enough', () => {
  assert.deepEqual(fitRow(1000, 3, 150, 8), { w: 150, overlap: 0 });
  const r = fitRow(240, 3, 100, 8);
  assert.ok(3 * r.w - 2 * r.overlap <= 240);
  assert.ok(3 * r.w - 2 * (r.overlap - 1) > 240);
  assert.deepEqual(fitRow(10, 1, 100), { w: 100, overlap: 0 });
});
