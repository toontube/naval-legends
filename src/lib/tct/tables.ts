// PEN (gun weight) vs ARM modifier, copied from the Basic rules table (src/data/cards/rules-basic.html).
export const WEIGHTS = ['UH', 'VH', 'H', 'M', 'L', 'VL'] as const;
export type Weight = (typeof WEIGHTS)[number];
// Row = PEN, column = ARM. Each step lighter gun = -1, each step lighter armour = +1, equal weight = -1.
export const PEN_VS_ARM: Record<Weight, Record<Weight, number>> = Object.fromEntries(
  WEIGHTS.map((pen, p) => [pen, Object.fromEntries(WEIGHTS.map((arm, a) => [arm, a - p - 1]))]),
) as Record<Weight, Record<Weight, number>>;

// Calibre (inches) -> base damage. Drach 2026-12-04 (Q7): the Basic rules have a calibre-to-damage table.
// TODO(drach-calibre-table): the new Basic rules .docx with that table is still a Gmail attachment and not in the repo.
// These rows are PLACEHOLDERS that reproduce the old calibre/3 values so play is unchanged; replace them with the
// printed table, row for row. Each row: [up to and including this calibre, base damage].
export const CALIBRE_DAMAGE: [number, number][] = [[5.9, 1], [8.9, 2], [11.9, 3], [14.9, 4], [17.9, 5], [99, 6]];
export const calibreDamage = (cal: number) => {
  const row = CALIBRE_DAMAGE.find(([max]) => cal <= max);
  if (!row) throw new Error(`no damage row for calibre ${cal}`);
  return row[1];
};
