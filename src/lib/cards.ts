// Card game set 01 data. Copied read-only from MOZUMA/CARD-GAME/set-01 (ships.json, backs.json, art/SOURCES.md).
import ships from '../data/cards/ships.json';
import backs from '../data/cards/backs.json';
import photos from '../data/cards/photos.json';
import shipHistory from '../data/cards/ship-history.json';

export type Ship = (typeof ships)[number];
export const SHIPS: Ship[] = ships;
export const story = (id: string): string => (backs as Record<string, string>)[id];
// Service record on the back of each ship card. Kept apart from ships.json (whose source of truth is set-01).
// Every date and claim was read on the pages in `sources`; tests/ship-history.test.ts checks the shape.
export interface ShipHistory {
  laidDown?: string; launched?: string; commissioned?: string; // omitted where sources disagree
  fate: { date: string; how: string };
  story: string; facts: string[];
  teaser: string; // grid card back, <= 12 words, drawn from the facts above
  sources: { label: string; url: string }[];
  storySlug?: string;
}
export const history = (id: string): ShipHistory | undefined => (shipHistory as Record<string, ShipHistory>)[id];
export const photo = (art: string) => (photos as Record<string, { page: string; licence: string; author: string; desc: string }>)[art];

export type ShipType = 'BB' | 'CA' | 'DD';
export const shipType = (cls: string): ShipType =>
  /battleship/i.test(cls) ? 'BB' : /cruiser/i.test(cls) ? 'CA' : 'DD';
export const TYPE_NAME: Record<ShipType, string> = { BB: 'Battleship', CA: 'Cruiser', DD: 'Destroyer' };
const RANGE: Record<string, string> = { U: 'Ultra Long (6 bands)', VL: 'Very Long (5 bands)', L: 'Long (4 bands)', M: 'Medium (3 bands)', S: 'Short (2 bands)' };
const WEIGHT: Record<string, string> = { UH: 'Ultra Heavy', VH: 'Very Heavy', H: 'Heavy', M: 'Medium', L: 'Light', VL: 'Very Light' };
const TDS: Record<string, string> = { H: 'Heavy', M: 'Medium', L: 'Light' };
const NATION: Record<string, string> = { us: 'United States', uk: 'United Kingdom', de: 'Germany', jp: 'Japan' };

const battery = ([r, txt]: string[]) =>
  !r ? 'None' : `${txt.replace(/\s*\((\w+)\)$/, (_m, w) => ` (PEN ${w}, ${WEIGHT[w] ?? w})`)}, range ${RANGE[r] ?? r}`;
// Matches the card face (set-01/tools/variants_c.py torp()): "6 tubes (3+3)" for split mounts, "10 tubes" otherwise.
export const torpedoes = (t: string) => {
  if (!t) return 'None';
  const split = t.match(/^(\d+)P, (\d+)S$/);
  return split ? `${+split[1] + +split[2]} tubes (${split[1]}+${split[2]})` : `${+t} tubes`;
};
// Class lines shortened on the card face (set-01/tools/variants_c.py CLS_SHORT).
const CLS_SHORT: Record<string, [string, string]> = {
  'hms-warspite': ['Queen Elizabeth-class BB', '1937 refit'],
  'prinz-eugen': ['Hipper-class heavy cruiser', '1941'],
};
export const cardClass = (s: Ship): [string, string] => CLS_SHORT[s.id] ?? [s.cls, s.fit];

export const statRows = (s: Ship): [string, string][] => [
  ['Faction', `${s.fac} (${NATION[s.flag]})`],
  ['Class', cardClass(s)[0] === s.cls ? s.cls : `${cardClass(s)[0]} (${s.cls})`],
  ['Type', `${TYPE_NAME[shipType(s.cls)]} (${shipType(s.cls)})`],
  ['As fitted', cardClass(s)[1]],
  ['Cost', `${s.cost} resources`],
  ['Health', String(s.hp)],
  ['Speed (SPD)', `${s.spd} (top speed ${s.kn} knots)`],
  ['Armour (ARM)', `${WEIGHT[s.arm]} (${s.arm}), belt ${s.belt ? `${s.belt} mm` : 'none'}`],
  ['Anti-aircraft (AA)', String(s.aa)],
  ['Torpedo defence (TDS)', TDS[s.tds] ?? 'None'],
  ['Accuracy range (AC)', RANGE[s.ac] ?? s.ac],
  ['Main battery', battery(s.main_txt)],
  ['Secondary battery', battery(s.sec_txt)],
  ['Torpedoes', torpedoes(s.torp)],
  ['Abilities', s.ab.join(', ') || 'None'],
  ['Full load displacement', `${s.fl_t.toLocaleString('en-GB')} t`],
];

// Ability (keyword) cards 09-15. Rule text is the current draft printed on the cards (set-01/tools/render.py).
import abilities from '../data/cards/abilities.json';
import flavour from '../data/cards/flavour.json';
export type Ability = (typeof abilities)[number];
export const ABILITIES: Ability[] = abilities;
export const flavourLine = (id: string): string | undefined => (flavour as Record<string, string>)[id];
export const shipsWith = (a: Ability): Ship[] => SHIPS.filter((s) => s.ab.includes(a.name));

// Navy and era for gallery filters. Era is the decade of the fit shown on the card.
export const navy = (s: Ship) => NATION[s.flag];
export const era = (s: Ship) => `${s.fit.match(/\d{3}/)![0]}0s`;

// Special and upgrade cards played from hand. Drachinifel's designs, copied verbatim from CARD-GAME/rules/special-cards.json.
import specials from '../data/cards/special-cards.json';
import { FLAG_NATION, SHIP_COPIES, specialId, type Entry } from './fleet';
export type Special = (typeof specials)[number] & { id: string };
export const SPECIALS: Special[] = specials.map((c) => ({ ...c, id: specialId(c.nation, c.name) }));
export const SPECIAL_GROUPS = ['USA', 'UK', 'Germany', 'Japan', 'Universal'] as const;
export const specialCount = (nation: string) => SPECIALS.filter((c) => c.nation === nation).reduce((t, c) => t + c.qty, 0);
export const CATALOG: Entry[] = [
  ...SHIPS.map((s) => ({ id: s.id, kind: 'ship' as const, name: s.name, nation: FLAG_NATION[s.flag], cost: s.cost, max: SHIP_COPIES, text: `${s.cls}, HP ${s.hp}, SPD ${s.spd}` })),
  ...SPECIALS.map((c) => ({ id: c.id, kind: 'special' as const, name: c.name, nation: c.nation as Entry['nation'], cost: null, max: c.qty, text: c.text })),
];

// Card icons. Built from CARD-GAME/set-01/icons/gemini (white silhouettes, 96px WebP). To swap the set, change this one path.
export const cardIcon = (name: string) => `/images/cards/icons-v2/${name}.webp`;
