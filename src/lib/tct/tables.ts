// PEN (gun weight) vs ARM modifier, copied from the Basic rules table (src/data/cards/rules-basic.html).
export const WEIGHTS = ['UH', 'VH', 'H', 'M', 'L', 'VL'] as const;
export type Weight = (typeof WEIGHTS)[number];
// Row = PEN, column = ARM. Each step lighter gun = -1, each step lighter armour = +1, equal weight = -1.
export const PEN_VS_ARM: Record<Weight, Record<Weight, number>> = Object.fromEntries(
  WEIGHTS.map((pen, p) => [pen, Object.fromEntries(WEIGHTS.map((arm, a) => [arm, a - p - 1]))]),
) as Record<Weight, Record<Weight, number>>;
// Drach's faction sheets add armour NONE (USN destroyers), one step below VL. The printed table has no NONE column;
// PROVISIONAL (ask Drach): extend it by the same rule, so NONE takes one more point than VL from every gun.
export const ARMOURS = [...WEIGHTS, 'NONE'] as const;
export type Armour = (typeof ARMOURS)[number];
export const penVsArm = (pen: Weight, arm: Armour) => ARMOURS.indexOf(arm) - WEIGHTS.indexOf(pen) - 1;

// Calibre (inches) -> base damage. Drach 2026-12-04 (Q7): the Basic rules have a calibre-to-damage table.
// Imported by scripts/tct-import-rules.ts from Basic rules 2026-12-04 (CARD-GAME/rules/basic-rules-v5.docx).
// Each row: [up to and including this calibre, base damage]. 16.2+ is stored as 99.
export const CALIBRE_DAMAGE: [number, number][] = [[5.5, 3], [7.9, 4], [11, 5], [14, 6], [16.1, 7], [99, 8]];
export const calibreDamage = (cal: number) => {
  const row = CALIBRE_DAMAGE.find(([max]) => cal <= max);
  if (!row) throw new Error(`no damage row for calibre ${cal}`);
  return row[1];
};

// Boundary: the tables of Drach's Basic rules .docx -> CALIBRE_DAMAGE rows. Used by scripts/tct-import-rules.ts.
// Finds the table whose header names calibre and damage. Calibre cells like '6"', '6-8"', 'up to 8"', '16"+'
// become an upper bound (largest number; "+" or "over" on the last row = no upper bound). Throws on anything unclear.
export function parseCalibreTable(tables: string[][][]): [number, number][] {
  const hits = tables.flatMap((t) => {
    const head = (t[0] ?? []).map((h) => h.toLowerCase());
    const c = head.findIndex((h) => h.includes('calib')), d = head.findIndex((h) => h.includes('dam'));
    return c >= 0 && d >= 0 ? [{ t, c, d }] : [];
  });
  if (hits.length !== 1) throw new Error(`expected 1 calibre/damage table in the rules, found ${hits.length}`);
  const { t, c, d } = hits[0];
  const rows = t.slice(1).filter((r) => r[c] || r[d]).map((r, i, all): [number, number] => {
    const nums = (r[c].match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    const dmg = Number(r[d].match(/-?\d+/)?.[0]);
    if (!nums.length || !Number.isFinite(dmg)) throw new Error(`calibre table row ${i + 2} unreadable: ${r.join(' | ')}`);
    const open = i === all.length - 1 && /\+|over|above/i.test(r[c]);
    return [open ? 99 : Math.max(...nums), dmg];
  });
  rows.forEach(([max], i) => { if (i && max <= rows[i - 1][0]) throw new Error(`calibre rows not ascending at row ${i + 2}`); });
  return rows;
}
