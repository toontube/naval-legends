// Bot vs bot: node scripts/tct-sim.ts [games] [starter|factions]. Shuffled decks, first player alternates.
// starter: the 8-ship STARTER decks, Allied = A, Axis = B. factions: Drach's USN deck (A) vs IJN deck (B).
import fs from 'node:fs';
import { toShipDef } from '../src/lib/tct/units.ts';
import { simulate } from '../src/lib/tct/sim.ts';
import { buildFleets } from '../src/lib/tct/fleets.ts';
const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
import { parseSpecials } from '../src/lib/tct/specials.ts';
const { defs: sheetDefs, fleets, specials } = buildFleets(['usn', 'ijn'].map((n) => read(`src/data/cards/factions/${n}.json`)), parseSpecials(read('src/data/cards/special-cards.json')));
const defs = [...read('src/data/cards/ships.json').map(toShipDef), ...sheetDefs];
const deck = (id: string) => fleets.find((f) => f.id === id)!.cards;
const factions = process.argv[3] === 'factions';
const r = simulate(defs, Number(process.argv[2] ?? 200), factions ? { A: deck('us'), B: deck('jp') } : undefined, specials);
console.log(JSON.stringify(factions ? { matchup: 'USN (A, alliedWins) vs IJN (B, axisWins)', ...r } : r, null, 2));
