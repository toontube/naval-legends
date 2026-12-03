// PEN (gun weight) vs ARM modifier, copied from the Basic rules table (src/data/cards/rules-basic.html).
export const WEIGHTS = ['UH', 'VH', 'H', 'M', 'L', 'VL'] as const;
export type Weight = (typeof WEIGHTS)[number];
// Row = PEN, column = ARM. Each step lighter gun = -1, each step lighter armour = +1, equal weight = -1.
export const PEN_VS_ARM: Record<Weight, Record<Weight, number>> = Object.fromEntries(
  WEIGHTS.map((pen, p) => [pen, Object.fromEntries(WEIGHTS.map((arm, a) => [arm, a - p - 1]))]),
) as Record<Weight, Record<Weight, number>>;
