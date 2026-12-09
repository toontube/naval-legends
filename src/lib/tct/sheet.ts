// Boundary: Drach's imported faction sheets (src/data/cards/factions/<navy>.json, see factions.ts) -> engine ShipDefs.
// Parse once here; the engine trusts the result. Every guess about what a sheet value means lives in RULES
// (rules.config.ts, the "faction sheets" block) so Drach's answer is a one-line change there.
import { RULES } from './rules.config.ts';
import { ARMOURS, WEIGHTS, type Armour, type Weight } from './tables.ts';
import { DECKS, type FactionShip } from './factions.ts';
import type { Ability, Battery, Mount, ShipDef } from './units.ts';

export type FactionSheet = { navy: string; ships: FactionShip[] };

// '9 * 16" (UH)', '8 * 16 (VH)', '6 * 8 " (M)', '4 * 4.7"(VL)'. Blank = no battery (Agano lists a range, no guns).
export function parseBattery(txt: string, range: string, w: 'main' | 'sec' = 'main'): Battery | null {
  if (!txt.trim()) return null;
  const m = txt.match(/^\s*(\d+)\s*[*x×]\s*(\d+(?:\.\d+)?)\s*"?\s*\(\s*([A-Z]+)\s*\)\s*$/i);
  const pen = m?.[3].toUpperCase();
  const reach = RULES.RANGE_REACH[w][range.trim().toUpperCase()];
  if (!m || !WEIGHTS.includes(pen as Weight)) throw new Error(`battery "${txt}" is not like 9 * 16" (UH)`);
  if (!reach) throw new Error(`range letter "${range}" for battery "${txt}" is not one of ${Object.keys(RULES.RANGE_REACH[w]).join('/')}`);
  return { guns: +m[1], calibre: +m[2], pen: pen as Weight, reach, short: reach === 1 };
}

// '10C', '4P, 4C, 4S', '20P, 20S'. reloadTubes: null = no reload, true = same tubes, n = n tubes per launcher.
export function parseTorpedoes(txt: string, reload: number | null | false): Mount[] {
  if (!txt.trim()) return [];
  return txt.split(',').map((part) => {
    const m = part.trim().match(/^(\d+)\s*([PSC])$/i);
    if (!m) throw new Error(`torpedoes "${txt}" are not like 10C or 4P, 4S`);
    const tubes = +m[1];
    return { side: m[2].toUpperCase() as Mount['side'], tubes, reload: reload === false ? 0 : (reload ?? tubes) };
  });
}

export function sheetArmour(a: string): Armour {
  if (ARMOURS.includes(a as Armour)) return a as Armour;
  const mapped = RULES.ARMOUR_FROM_NUMBER[Number(a)];
  if (!mapped) throw new Error(`armour "${a}" has no letter in RULES.ARMOUR_FROM_NUMBER`);
  return mapped;
}

// Special Abilities text -> abilities, in the order the card names them. Unknown text throws, so a new special card
// cannot slip into play doing nothing.
const ABILITY_TEXT: [RegExp, (m: RegExpMatchArray) => Ability][] = [
  [/flood the tanks/i, () => ({ kind: 'flood-tanks' })],
  [/fire everything/i, () => ({ kind: 'fire-everything' })],
  [/dance like a pirate/i, () => ({ kind: 'torpedo-dodge' })],
  [/admiral lee.*?(\d+) points? of additional damage/i, (m) => ({ kind: 'main-bonus', dmg: +m[1] })],
  [/luck vampire/i, () => ({ kind: 'luck-vampire' })],
  [/type 93/i, () => ({ kind: 'fast-torpedoes', bands: 2 })],
  [/tough to kill.*?by (\d+)/i, (m) => ({ kind: 'torpedo-armour', less: +m[1] })],
  [/born survivor/i, () => ({ kind: 'born-survivor' })],
  [/can reload (?:(\d+) )?torps/i, (m) => ({ kind: 'reload', tubes: m[1] ? +m[1] : null })],
];
export function parseAbilities(txt: string, ship: string): Ability[] {
  if (!txt.trim()) return [];
  const hits = ABILITY_TEXT.flatMap(([re, make]) => {
    const m = txt.match(re);
    return m ? [{ at: m.index ?? 0, a: make(m) }] : [];
  }).sort((x, y) => x.at - y.at);
  if (!hits.length) throw new Error(`${ship}: special ability "${txt}" is not known to sheet.ts ABILITY_TEXT`);
  return hits.map((h) => h.a);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Not on the sheets. Only orders the bot's activations and labels the no-art card: hp 8+ battleship, 3 or less destroyer.
const kindOf = (hp: number): ShipDef['kind'] => (hp >= 8 ? 'BB' : hp <= 3 ? 'DD' : 'CA');

export function toFactionDef(s: FactionShip): ShipDef {
  const x = s.extra;
  const abilities = parseAbilities(x['Special Abilities'] ?? '', s.name);
  const reload = abilities.find((a) => a.kind === 'reload');
  return {
    id: `${s.navy}-${slug(s.name)}${s.special ? '-special' : ''}`, name: s.name, fac: DECKS[s.deck].side, kind: kindOf(s.hp),
    cost: s.cost, hp: s.hp, spd: s.spd, arm: sheetArmour(s.arm), tds: !!x.TDS && x.TDS !== '-',
    main: parseBattery(x['Main Battery #2'] ?? '', x['Main Battery'] ?? '', 'main'),
    sec: parseBattery(x['Secondary Battery #2'] ?? '', x['Secondary Battery'] ?? 'S', 'sec'),
    mounts: parseTorpedoes(x['Torpedo Battery'] ?? '', reload ? (reload as { tubes: number | null }).tubes : false),
    abilities, art: true, // render: public/images/cards/render/<id>.webp (scripts/tct-render-sheet-cards.py; a test checks it exists)
  };
}
export const factionDefs = (sheet: FactionSheet) => sheet.ships.map(toFactionDef);
// The deck: every ship id repeated by its copy count (60 cards for USN and IJN).
export const factionFleet = (sheet: FactionSheet) => factionDefs(sheet).flatMap((d, i) => Array<string>(sheet.ships[i].copies).fill(d.id));
