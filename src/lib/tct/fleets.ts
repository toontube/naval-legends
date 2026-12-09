// The decks free battle offers: the 8-ship starter pair, then one deck per base faction built from Drach's sheets
// (src/data/cards/factions/<navy>.json). Several navies feed one deck (Italy -> Germany/Italy, Drach Q29).
// A deck is offered only once its rival deck exists too, so a new sheet appears with no code change: import the
// British sheet and the German one, and "United Kingdom vs Germany / Italy" shows up.
// Pure: the page (play.astro) and scripts/tct-sim.ts load the sheet JSON and pass it in.
import { STARTER, type Faction, type ShipDef } from './units.ts';
import { factionDefs, factionFleet, type FactionSheet } from './sheet.ts';
import { DECKS, NAVY_DECK, type DeckId } from './factions.ts';
import { specialCards, type SpecialDef } from './specials.ts';

export type FleetId = 'starter-allied' | 'starter-axis' | DeckId;
export type Fleet = { id: FleetId; label: string; fac: Faction; cards: string[]; vs: FleetId };
// Historical opponents. PROVISIONAL: Drach has not said which decks face which; this is the WW2 theatre pairing.
export const RIVAL: Record<DeckId, DeckId> = { us: 'jp', jp: 'us', uk: 'de', de: 'uk' };

// specials: Drach's special cards (specials.ts). Each faction deck gets the copies of its wired ones shuffled in.
export function buildFleets(sheets: FactionSheet[], specials: SpecialDef[] = []): { fleets: Fleet[]; defs: ShipDef[]; specials: SpecialDef[] } {
  const byDeck = new Map<DeckId, string[]>();
  for (const sh of sheets) {
    const deck = NAVY_DECK[sh.navy];
    if (!deck) throw new Error(`sheet for unknown navy "${sh.navy}"`);
    byDeck.set(deck, [...(byDeck.get(deck) ?? []), ...factionFleet(sh)]);
  }
  const order = Object.keys(DECKS) as DeckId[];
  const decks = order.filter((d) => byDeck.has(d) && byDeck.has(RIVAL[d])).sort((a, b) => pairRank(a) - pairRank(b));
  return {
    defs: sheets.flatMap(factionDefs), specials,
    fleets: [
      { id: 'starter-allied', label: 'Starter Allied', fac: 'Allied', cards: STARTER.Allied, vs: 'starter-axis' },
      { id: 'starter-axis', label: 'Starter Axis', fac: 'Axis', cards: STARTER.Axis, vs: 'starter-allied' },
      ...decks.map((d) => ({ id: d, label: DECKS[d].name, fac: DECKS[d].side as Faction, cards: [...byDeck.get(d)!, ...specialCards(specials, d)], vs: RIVAL[d] })),
    ],
  };
}
// Keep each pair together in the menu: us, jp, then uk, de.
const pairRank = (d: DeckId) => ({ us: 0, jp: 1, uk: 2, de: 3 })[d];
