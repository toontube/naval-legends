// Dumps the card-face data for every ship on Drach's faction sheets, for the card renderer
// (scripts/tct-render-sheet-cards.py), and the wired special cards to <out>.specials.json (scripts/tct-render-specials.py).
// Usage: node scripts/tct-card-data.ts <out.json> [navy ...]
// Uses the same toFactionDef as the game, so a card face can never disagree with how the ship plays.
import fs from 'node:fs';
import { factionDefs, type FactionSheet } from '../src/lib/tct/sheet.ts';
import { parseSpecials, wiredSpecials } from '../src/lib/tct/specials.ts';

const [out, ...navies] = process.argv.slice(2);
if (!out) { console.error('usage: node scripts/tct-card-data.ts <out.json> [navy ...]'); process.exit(2); }
const dir = 'src/data/cards/factions';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && (!navies.length || navies.includes(f.slice(0, -5))));
const cards = files.flatMap((f) => {
  const sheet: FactionSheet = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
  return factionDefs(sheet).map((d, i) => {
    const x = sheet.ships[i].extra;
    // Raw sheet text the engine does not use but the face shows: range letters, AA, TDS, AC, ability text.
    return { ...d, navy: sheet.navy, deck: sheet.ships[i].deck, sheet: { mainRange: x['Main Battery'] ?? '', secRange: x['Secondary Battery'] ?? '',
      torp: x['Torpedo Battery'] ?? '', aa: x.AA ?? '', tds: x.TDS ?? '', ac: x.AC ?? '', ability: x['Special Abilities'] ?? '' } };
  });
});
fs.writeFileSync(out, JSON.stringify(cards, null, 1));
console.log(`${out}: ${cards.length} cards from ${files.join(', ')}`);
const specials = wiredSpecials(parseSpecials(JSON.parse(fs.readFileSync('src/data/cards/special-cards.json', 'utf8'))));
fs.writeFileSync(out.replace(/\.json$/, '') + '.specials.json', JSON.stringify(specials, null, 1));
console.log(`${specials.length} wired special cards`);
