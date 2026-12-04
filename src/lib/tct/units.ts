// Boundary: turn a raw card (ships.json) into the engine's ShipDef once, at load. Inside the engine, trust it.
import { WEIGHTS, type Weight } from './tables.ts';
export type Faction = 'Allied' | 'Axis';
export type Battery = { guns: number; calibre: number; pen: Weight; short: boolean };
export type ShipDef = {
  id: string; name: string; fac: Faction; kind: 'BB' | 'CA' | 'DD';
  cost: number; hp: number; spd: number; arm: Weight; tds: boolean; // false when the card's TDS box is '-'
  main: Battery | null; sec: Battery | null; mounts: number[]; // torpedo tubes per mount, e.g. [3, 3] for "3P, 3S"
};
type RawShip = { id: string; name: string; fac: string; cls: string; cost: number; hp: number; spd: number; arm: string;
  main: (number | string)[]; sec: (number | string)[]; main_txt: string[]; sec_txt: string[]; torp: string; tds: string };
const weight = (w: string | undefined): Weight => {
  if (!WEIGHTS.includes(w as Weight)) throw new Error(`bad weight ${w}`);
  return w as Weight;
};
const battery = (b: (number | string)[], txt: string[]): Battery | null => {
  if (!b || b.length < 3 || !txt[0]) return null;
  return { guns: Number(b[0]), calibre: Number(b[1]), short: b[2] === 'S', pen: weight(txt[1].match(/\((\w+)\)\s*$/)?.[1]) };
};
export const toShipDef = (s: RawShip): ShipDef => {
  if (s.fac !== 'Allied' && s.fac !== 'Axis') throw new Error(`bad faction ${s.fac}`);
  const split = s.torp.match(/^(\d+)P, (\d+)S$/);
  return {
    id: s.id, name: s.name, fac: s.fac, cost: s.cost, hp: s.hp, spd: s.spd, arm: weight(s.arm), tds: !!s.tds && s.tds !== '-',
    kind: /battleship/i.test(s.cls) ? 'BB' : /cruiser/i.test(s.cls) ? 'CA' : 'DD',
    main: battery(s.main, s.main_txt), sec: battery(s.sec, s.sec_txt),
    mounts: split ? [+split[1], +split[2]] : s.torp ? [+s.torp] : [],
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
