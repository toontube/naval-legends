// Boundary: Drach's special-upgrades sheet (navcard-special-upgrades-v3.xlsx -> src/data/cards/special-cards.json,
// 85 cards) -> SpecialDef. Parsed once here; the engine trusts the result.
// A card gets an effect only when its sheet text maps exactly onto what the engine can do. Everything else keeps
// effect: null, stays out of the decks, and is listed as PROVISIONAL in the PR until Drach's rules are settled.
import type { DeckId } from './factions.ts';

export type SpecialEffect = { t: 'resources'; n: number }; // gain n resources this turn
export type SpecialDef = { id: string; name: string; nation: string; deck: DeckId | 'any'; qty: number; text: string;
  cost: number; effect: SpecialEffect | null };
type Row = { nation: string; name: string; qty: number; text: string };

const NATION_DECK: Record<string, DeckId | 'any'> = { USA: 'us', UK: 'uk', Germany: 'de', Japan: 'jp', Universal: 'any' };
// PROVISIONAL: the sheet gives special cards no cost. Free to play until Drach says otherwise.
const SPECIAL_COST = 0;
// Sheet text -> effect. Only "this turn" resource gains are exact today: no target, no choice, nothing lasting.
const EFFECTS: [RegExp, (m: RegExpMatchArray) => SpecialEffect][] = [
  [/^gain \+(\d+) resources? for this turn$/i, (m) => ({ t: 'resources', n: +m[1] })],
];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function parseSpecials(rows: Row[]): SpecialDef[] {
  return rows.map((r) => {
    const deck = NATION_DECK[r.nation];
    if (!deck) throw new Error(`special card ${r.name}: unknown nation "${r.nation}"`);
    if (!Number.isInteger(r.qty) || r.qty < 1) throw new Error(`special card ${r.name}: qty ${r.qty}`);
    const hit = EFFECTS.map(([re, make]) => r.text.trim().match(re) && make(r.text.trim().match(re)!)).find(Boolean);
    return { id: `sp-${deck}-${slug(r.name)}`, name: r.name, nation: r.nation, deck, qty: r.qty, text: r.text, cost: SPECIAL_COST, effect: hit || null };
  });
}
export const wiredSpecials = (all: SpecialDef[]) => all.filter((s) => s.effect);
// The copies of a deck's wired specials, to shuffle in with its ships.
export const specialCards = (all: SpecialDef[], deck: DeckId) =>
  wiredSpecials(all).filter((s) => s.deck === deck).flatMap((s) => Array<string>(s.qty).fill(s.id));
