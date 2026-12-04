// Bot vs bot: node scripts/tct-sim.ts [games]. free-play STARTER decks (shuffled), Allied = A, Axis = B, first player alternates.
import fs from 'node:fs';
import { toShipDef } from '../src/lib/tct/units.ts';
import { simulate } from '../src/lib/tct/sim.ts';
const defs = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8')).map(toShipDef);
console.log(JSON.stringify(simulate(defs, Number(process.argv[2] ?? 200)), null, 2));
