// The play table's geometry, from the viewport alone. Pure, so the sizes are tested and the board never depends on
// what is inside it: the four rangebands get FIXED heights here, and a crowded band overlaps its cards instead of
// growing (the old layout let a band grow when a ship arrived, which shifted the page).
export type Table = {
  compact: boolean;  // phone layout
  rows: 2 | 4;       // 2: landscape, bands laid out 2x2 (enemy row on top); 4: bands stacked
  topH: number;      // opponent bar (portrait + speech)
  bottomH: number;   // your bar + the hand (a whole hand card shows at rest)
  bandH: number;     // each of the four bands
  unitW: number; unitH: number; // a ship on the board
  handW: number;     // a card in the hand (full card; part of it hangs below the screen edge until lifted)
  handPeek: number;  // how much of a hand card shows at rest (the whole card)
  inspectW: number;  // the full-size inspect view
};
export const GAP = 4;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const COMPACT_BELOW = 700;
export const CARD_RATIO = 134 / 96; // hand card height / width (the printed card)

export function tableLayout(vw: number, vh: number): Table {
  const compact = vw < COMPACT_BELOW;
  // Four stacked bands cannot give a readable card on a short landscape screen (1440x779: 117px), so a landscape
  // table lays them out 2x2 and the wide bands stop being empty (UX pass 4, Max 2026-12-04).
  const rows = !compact && vw >= vh * 1.25 ? 2 : 4;
  const topH = 60;
  const handW = compact ? clamp(Math.round(vw * 0.22), 80, 100) : clamp(Math.round(vh * 0.155), 110, 170);
  const handPeek = Math.round(handW * CARD_RATIO);    // the whole hand card, stat row included
  const bottomH = handPeek + (compact ? 8 : 12);
  const boardH = Math.max(rows * 64, vh - topH - bottomH - 2 * GAP);
  const bandH = Math.floor((boardH - (rows - 1) * GAP) / rows);
  // A board card is the whole printed card at 88% of the band (Max, 2026-12-04): no crop, ratio from the print.
  const unitH = Math.round(bandH * 0.88);
  const unitW = Math.round(unitH / CARD_RATIO);
  const inspectW = compact ? Math.round(vw * 0.7) : clamp(Math.round(vh * 0.42), 260, 380);
  return { compact, rows, topH, bottomH, bandH, unitW, unitH, handW, handPeek, inspectW };
}

/** Width per ship and the overlap needed so n ships always fit in one band row (negative margin between them). */
export function fitRow(rowW: number, n: number, w: number, gap = 6): { w: number; overlap: number } {
  if (n <= 1 || n * w + (n - 1) * gap <= rowW) return { w, overlap: 0 };
  return { w, overlap: Math.ceil((n * w - rowW) / (n - 1)) }; // margin-left: -overlap on every card after the first
}

/** CSS custom properties for the table root. */
export const tableVars = (t: Table): Record<string, string> => ({
  '--tct-top': `${t.topH}px`, '--tct-bottom': `${t.bottomH}px`, '--tct-band': `${t.bandH}px`,
  '--tct-unit-w': `${t.unitW}px`, '--tct-unit-h': `${t.unitH}px`, '--tct-hand-w': `${t.handW}px`,
  '--tct-hand-peek': `${t.handPeek}px`, '--tct-inspect-w': `${t.inspectW}px`, '--tct-rows': String(t.rows),
});
