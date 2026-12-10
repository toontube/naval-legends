// One step to import one of Drach's faction sheets:  node scripts/tct-import-faction.ts <sheet.xlsx> <navy>
// navy: usn | rn | km | rm | ijn. Writes src/data/cards/factions/<navy>.json. Rejects the whole sheet on any bad row.
// The play engine does not read these files yet: wiring them into decks waits for the full stats (see PR notes).
import fs from 'node:fs';
import { readSheet } from './lib/ooxml.ts';
import { parseFactionSheet, checkDeck, NAVY_DECK } from '../src/lib/tct/factions.ts';

const [file, navy] = process.argv.slice(2);
if (!file || !navy) {
  console.error(`usage: node scripts/tct-import-faction.ts <sheet.xlsx> <${Object.keys(NAVY_DECK).join('|')}>`);
  process.exit(2);
}
const ships = parseFactionSheet(readSheet(file), navy);
const out = `src/data/cards/factions/${navy}.json`;
fs.mkdirSync('src/data/cards/factions', { recursive: true });
fs.writeFileSync(out, JSON.stringify({ source: file.split('/').pop(), navy, ships }, null, 1) + '\n');
const specials = ships.filter((s) => s.special).length;
console.log(`${out}: ${ships.length} ships (${specials} special, italic in the sheet), ${ships.reduce((n, s) => n + s.copies, 0)} cards with copies`);
for (const p of checkDeck(ships)) console.warn(`note: ${p} (fine for one navy of a shared deck)`);
