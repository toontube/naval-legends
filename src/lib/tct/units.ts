// Boundary: turn a raw card (ships.json) into the engine's ShipDef once, at load. Inside the engine, trust it.
import { WEIGHTS, type Armour, type Weight } from './tables.ts';
export type Faction = 'Allied' | 'Axis';
// reach: how many bands away it can shoot (1 = adjacent only, 3 = anywhere). short = reach 1 (kept for the bot).
export type Battery = { guns: number; calibre: number; pen: Weight; short: boolean; reach: number };
// One torpedo launcher. side P/S: one of the two per turn; C (centreline): any time. reload: tubes on the second
// shot (0 = single use, printed Basic default).
export type Mount = { side: 'P' | 'S' | 'C'; tubes: number; reload: number };
// Special card abilities from the sheets' Special Abilities column (sheet.ts parses the text).
export type Ability =
  | { kind: 'flood-tanks' } // Texas: +1 main range if she has not moved (accuracy: no effect in Basic)
  | { kind: 'fire-everything' } // Helena: main battery auto-hits once per game (Basic guns always hit: no effect)
  | { kind: 'torpedo-dodge' } // Kidd: once per game a torpedo attack on her misses
  | { kind: 'main-bonus'; dmg: number } // Washington: +2 damage every main battery hit
  | { kind: 'luck-vampire' } // Yudachi: floor of 1 health after a friendly ship sank
  | { kind: 'fast-torpedoes'; bands: number } // Kitakami: torpedoes travel 2 bands a turn
  | { kind: 'torpedo-armour'; less: number } // Musashi: torpedo damage -1
  | { kind: 'born-survivor' } // Takao: the first time she would sink, she stays on 1 health
  | { kind: 'reload'; tubes: number | null }; // reload torpedoes once (tubes per side, null = same as the launcher)
export type ShipDef = {
  id: string; name: string; fac: Faction; kind: 'BB' | 'CA' | 'DD';
  cost: number; hp: number; spd: number; arm: Armour; tds: boolean; // false when the card's TDS box is '-'
  main: Battery | null; sec: Battery | null; mounts: Mount[];
  abilities: Ability[]; art: boolean; // art: a printed card render exists under /images/cards/render/
};
export const has = <K extends Ability['kind']>(d: ShipDef, k: K) => d.abilities.find((a): a is Extract<Ability, { kind: K }> => a.kind === k);
type RawShip = { id: string; name: string; fac: string; cls: string; cost: number; hp: number; spd: number; arm: string;
  main: (number | string)[]; sec: (number | string)[]; main_txt: string[]; sec_txt: string[]; torp: string; tds: string };
const weight = (w: string | undefined): Weight => {
  if (!WEIGHTS.includes(w as Weight)) throw new Error(`bad weight ${w}`);
  return w as Weight;
};
// Printed rule: main reaches anywhere unless (S); secondary only the adjacent band.
const battery = (b: (number | string)[], txt: string[], w: 'main' | 'sec'): Battery | null => {
  if (!b || b.length < 3 || !txt[0]) return null;
  const short = b[2] === 'S';
  return { guns: Number(b[0]), calibre: Number(b[1]), short, pen: weight(txt[1].match(/\((\w+)\)\s*$/)?.[1]),
    reach: w === 'main' && !short ? 3 : 1 };
};
export const toShipDef = (s: RawShip): ShipDef => {
  if (s.fac !== 'Allied' && s.fac !== 'Axis') throw new Error(`bad faction ${s.fac}`);
  const split = s.torp.match(/^(\d+)P, (\d+)S$/);
  return {
    id: s.id, name: s.name, fac: s.fac, cost: s.cost, hp: s.hp, spd: s.spd, arm: weight(s.arm), tds: !!s.tds && s.tds !== '-',
    kind: /battleship/i.test(s.cls) ? 'BB' : /cruiser/i.test(s.cls) ? 'CA' : 'DD',
    main: battery(s.main, s.main_txt, 'main'), sec: battery(s.sec, s.sec_txt, 'sec'),
    // A single number on the printed cards is one central launcher (Fletcher "10").
    mounts: split ? [{ side: 'P', tubes: +split[1], reload: 0 }, { side: 'S', tubes: +split[2], reload: 0 }]
      : s.torp ? [{ side: 'C', tubes: +s.torp, reload: 0 }] : [],
    abilities: [], art: true,
  };
};
export const QUICKSTART: Record<Faction, string[]> = {
  Allied: ['uss-iowa', 'hms-belfast', 'uss-fletcher'],
  Axis: ['bismarck', 'prinz-eugen', 'yukikaze'],
};
// Free-play decks: the 8 printed ships with repeat copies (Drach: decks use copies). Quickstart stays for the tutorial.
// Copy counts tuned 2026-12-04 with 200-game bot self-play (scripts/tct-sim.ts); about 59% first-player wins.
const copies = (c: Record<string, number>) => Object.entries(c).flatMap(([id, n]) => Array<string>(n).fill(id));
export const STARTER: Record<Faction, string[]> = {
  Allied: copies({ 'uss-iowa': 2, 'hms-warspite': 2, 'hms-belfast': 5, 'uss-fletcher': 7 }),
  Axis: copies({ bismarck: 1, yamato: 2, 'prinz-eugen': 5, yukikaze: 9 }),
};
