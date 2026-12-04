// The play table's geometry, from the viewport alone. Pure, so the sizes are tested and the board never depends on
// what is inside it: the four rangebands get FIXED heights here, and a crowded band overlaps its cards instead of
// growing (the old layout let a band grow when a ship arrived, which shifted the page).
export type Table = {
  compact: boolean;  // phone layout
  cols: boolean;     // landscape: four full-height columns side by side, Your Long | Your Short | Enemy Short | Enemy Long
                     // (the line of range reads as a line). Otherwise four stacked rows, Enemy Long on top.
  topH: number;      // opponent bar (portrait + speech)
  bottomH: number;   // your bar + the hand (a whole hand card shows at rest)
  bandH: number;     // each of the four bands (a column's full height, or a row's height)
  colW: number;      // a column's width (cols only; 0 in rows)
  headH: number;     // the band's label strip; cards sit below it, so the label never covers a card
  unitW: number; unitH: number; // a ship on the board: the printed card art, 63:88 (its 2px frame sits outside)
  stats: 'beside' | 'over' | 'under'; // the real-text stats: beside the card (desktop), over its foot (tight
                     // desktop columns) or in a one-line strip under the whole card (phone)
  salvoH: number;    // cols: a reserved slot under a column's two cards for the torpedo chip (0 in rows, where it sits beside them)
  stripH: number;    // the phone strip's height under each board card (0 elsewhere)
  stripW: number;    // the phone strip's width: at least the card, never under 100px (HP bar + gun + torpedoes at 12px)
  handW: number;     // a card in the hand
  handPeek: number;  // a hand card's full height at rest (desktop: the whole printed card; phone: the whole tile)
  handArtH: number;  // phone: the art part of a hand tile (name, cost and stat row in real text under it)
  inspectW: number;  // the full-size inspect view
};
export const GAP = 4;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const COMPACT_BELOW = 700;
export const CARD_RATIO = 88 / 63; // card height / width: the printed poker card (the 480x670 art is the same ratio)
const RAIL = 168 + 10, SIDE_PAD = 16; // END TURN rail + its gap, table side padding (play.css)
const BAND_PAD = 10, FRAME = 4;       // band padding (5px top and bottom; phone 2px), card frame (2px each side)
const STATS_W = 96 + 6;               // the stat strip beside a card, with its gap
const STRIP_H = 18, STRIP_GAP = 2;    // phone: the one-line stat strip under a board card (12px text), and its gap
const TILE_TEXT = 36;
const SALVO_H = 26;                   // the torpedo chip (.75rem text, 4px padding, 1px border)                 // phone hand tile: name line + stat line under the art

/** A card of width w, snapped so width and height both round to the printed 63:88. */
const card = (w: number) => ({ unitW: w, unitH: Math.round(w * CARD_RATIO) });

export function tableLayout(vw: number, vh: number): Table {
  const compact = vw < COMPACT_BELOW;
  const cols = !compact && vw >= vh * 1.25;
  const topH = 60;
  const headH = compact ? 16 : 22;
  const handW = compact ? clamp(Math.round(vw * 0.27), 96, 112) : clamp(Math.round(vh * 0.155), 110, 170);
  const handArtH = compact ? Math.round(handW * 0.62) : Math.round(handW * CARD_RATIO);
  const handPeek = compact ? handArtH + TILE_TEXT : handArtH; // desktop: the whole printed card, stat row included
  const bottomH = handPeek + (compact ? 8 : 12);
  const stripH = compact ? STRIP_H : 0;
  const n = cols ? 1 : 4;
  const boardH = Math.max(n * 64, vh - topH - bottomH - 2 * GAP);
  const bandH = Math.floor((boardH - (n - 1) * GAP) / n);
  const roomH = bandH - headH - (compact ? 4 : BAND_PAD);            // under the label strip
  let colW = 0, statsBeside = !compact, size;
  const roomCard = roomH - stripH - (compact ? STRIP_GAP : 0);
  if (cols) {
    colW = Math.floor((vw - SIDE_PAD - RAIL - 3 * GAP) / 4);
    // Two whole cards stack in a column without overlap; a third overlaps (play.css), the last stays inside.
    const fromH = Math.floor(Math.floor((roomH - 2 * FRAME - GAP - SALVO_H - GAP) / 2) / CARD_RATIO);
    const besideW = colW - 12 - FRAME - STATS_W;
    statsBeside = besideW >= 0.75 * fromH;
    size = card(Math.max(24, Math.min(fromH, statsBeside ? besideW : colW - 12 - FRAME)));
  } else {
    size = card(Math.floor((roomCard - (compact ? 2 : FRAME)) / CARD_RATIO)); // phone frame is 1px
  }
  const inspectW = compact ? Math.round(vw * 0.7) : clamp(Math.round(vh * 0.42), 260, 380);
  const stats = compact ? 'under' : statsBeside ? 'beside' : 'over';
  const stripW = compact ? Math.max(size.unitW + 2, 100) : 0;
  const salvoH = cols ? SALVO_H : 0;
  return { compact, cols, topH, bottomH, bandH, colW, headH, ...size, stats, salvoH, stripH, stripW, handW, handPeek, handArtH, inspectW };
}

/** Desktop hover inspect: a hand card shows it on the right (Your Long is the left column); a ship shows it on the
 *  half of the screen away from that ship, so the ship you point at stays visible. */
export function inspectSide(from: 'hand' | 'ship', x: number, vw: number): 'left' | 'right' {
  return from === 'hand' || x < vw / 2 ? 'right' : 'left';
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
  '--tct-hand-peek': `${t.handPeek}px`, '--tct-hand-art': `${t.handArtH}px`, '--tct-strip': `${t.stripH}px`, '--tct-strip-w': `${t.stripW}px`, '--tct-inspect-w': `${t.inspectW}px`, '--tct-head': `${t.headH}px`,
});

/** Hover inspect needs a real hovering pointer: a mouse-type event on a hover:none device never gets a pointerleave, so the inspect would stick. */
export function hoverInspects(pointerType: string, canHover: boolean): boolean {
  return pointerType === 'mouse' && canHover;
}
