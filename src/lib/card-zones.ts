// Where things sit on a set 01 ship card, in % of the card image (744 x 1039).
// Measured on the USS Iowa render; every ship card uses the same frame. Used by the card anatomy
// spotlight and by the depth layers of the card tilt, so both line up with the printed card at any width.
export type Box = { x: number; y: number; w: number; h: number };

export const ZONES = {
  cost: { x: 2.5, y: 2, w: 16, h: 12 },
  health: { x: 79, y: 3, w: 19, h: 10 },
  weapons: { x: 1.5, y: 63.5, w: 97, h: 17.5 },
  abilities: { x: 6, y: 81, w: 88, h: 6.5 },
  stats: { x: 3, y: 87.5, w: 94, h: 11.5 },
} satisfies Record<string, Box>;
export type Zone = keyof typeof ZONES;

/** clip-path that keeps only the box. */
export const inset = (b: Box) => `inset(${b.y}% ${100 - b.x - b.w}% ${100 - b.y - b.h}% ${b.x}%)`;

// Parallax layers, back to front. Each is the card image clipped to a band; at rest they rebuild the card exactly.
// depth is the share of --tilt-depth a layer slides at full lean: the art sinks, the frame and stat panel rise.
export const LAYERS: { name: string; box: Box; depth: number }[] = [
  { name: 'art', box: { x: 0, y: 11, w: 100, h: 53 }, depth: -0.4 },
  { name: 'frame', box: { x: 0, y: 0, w: 100, h: 13.5 }, depth: 0.25 },
  { name: 'panel', box: { x: 0, y: 61.5, w: 100, h: 38.5 }, depth: 0.5 },
];

export const ANATOMY: { key: string; label: string; zone: Zone; pin: [number, number]; text: string }[] = [
  { key: 'A', label: 'Cost', zone: 'cost', pin: [5, 4], text: 'Cost: resources you pay to play it.' },
  { key: 'B', label: 'Health', zone: 'health', pin: [96, 4], text: 'Health: damage it takes before it sinks.' },
  { key: 'C', label: 'Weapons', zone: 'weapons', pin: [4, 70], text: 'Weapons: guns x calibre, range pips and PEN, the punch against armour.' },
  { key: 'D', label: 'Abilities', zone: 'abilities', pin: [50, 84], text: 'Abilities, such as Advanced Radar. Each has its own card.' },
  { key: 'E', label: 'Stats', zone: 'stats', pin: [97, 92], text: 'Stats: SPD, ARM, AA, TDS and AC.' },
];
