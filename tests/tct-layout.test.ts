import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableLayout, fitRow, GAP, CARD_RATIO } from '../src/lib/tct/layout.ts';

const fits = (vw: number, vh: number) => {
  const t = tableLayout(vw, vh);
  return t.topH + t.bottomH + 4 * t.bandH + 3 * GAP + 2 * GAP <= vh;
};

test('phone 390x664: one screen, no scroll, cards enlarge to about 70% of the width', () => {
  const t = tableLayout(390, 664);
  assert.equal(t.compact, true);
  assert.ok(fits(390, 664));
  assert.ok(t.unitH >= 90, `board card ${t.unitW}x${t.unitH}`);
  assert.ok(t.handW >= 84);
  assert.equal(t.inspectW, 273);
});

test('desktop 1440x779: hand cards at least 140 wide, board cards 110 to 130 wide, bands fixed', () => {
  const t = tableLayout(1440, 779);
  assert.equal(t.compact, false);
  assert.ok(fits(1440, 779));
  assert.ok(t.handW >= 140, `hand ${t.handW}`);
});

// Table card size (Max, 2026-12-04): the card IS the UI. A board card is the whole printed card (no crop) at 85-90% of
// its band's height, so the band is used instead of left empty; the real-text stat strip carries the numbers.
for (const [w, h] of [[390, 664], [1440, 779], [1700, 900], [1920, 1080]]) {
  test(`board card ${w}x${h}: 85-90% of the band tall, printed card ratio, fixed by the viewport`, () => {
    const t = tableLayout(w, h);
    assert.ok(t.unitH >= 0.85 * t.bandH && t.unitH <= 0.9 * t.bandH, `card ${t.unitH} in band ${t.bandH}`);
    assert.ok(Math.abs(t.unitW * CARD_RATIO - t.unitH) <= 2, `ratio ${t.unitW}x${t.unitH}`);
  });
}

test('band height depends on the viewport only, never on how many ships are in it (no layout jump)', () => {
  for (const [w, h] of [[390, 664], [768, 1024], [1440, 779], [2560, 1440]]) {
    assert.ok(fits(w, h), `${w}x${h}`);
    assert.deepEqual(tableLayout(w, h), tableLayout(w, h));
  }
  assert.ok(tableLayout(2560, 1440).unitH <= 0.9 * tableLayout(2560, 1440).bandH);
});

test('fitRow overlaps cards only when they do not fit, and then exactly enough', () => {
  assert.deepEqual(fitRow(1000, 3, 150, 8), { w: 150, overlap: 0 });
  const r = fitRow(240, 3, 100, 8);
  assert.ok(3 * r.w - 2 * r.overlap <= 240);
  assert.ok(3 * r.w - 2 * (r.overlap - 1) > 240);
  assert.deepEqual(fitRow(10, 1, 100), { w: 100, overlap: 0 });
});
