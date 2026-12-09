// One step to take the calibre-to-damage table from Drach's Basic rules:  node scripts/tct-import-rules.ts <Basic.docx>
// Rewrites the CALIBRE_DAMAGE line in src/lib/tct/tables.ts. Review the diff, remove the TODO, run npm test + tct-sim.
import fs from 'node:fs';
import { readDocxTables } from './lib/ooxml.ts';
import { parseCalibreTable } from '../src/lib/tct/tables.ts';

const file = process.argv[2];
if (!file) { console.error('usage: node scripts/tct-import-rules.ts <Card Game Basic Rules.docx>'); process.exit(2); }
const rows = parseCalibreTable(readDocxTables(file));
const path = 'src/lib/tct/tables.ts';
const src = fs.readFileSync(path, 'utf8');
const line = /^export const CALIBRE_DAMAGE: \[number, number\]\[\] = .*;$/m;
if (!line.test(src)) throw new Error('CALIBRE_DAMAGE line not found in tables.ts');
fs.writeFileSync(path, src.replace(line, `export const CALIBRE_DAMAGE: [number, number][] = ${JSON.stringify(rows).replace(/,/g, ', ')};`));
console.log(`CALIBRE_DAMAGE <- ${JSON.stringify(rows)} (from ${file.split('/').pop()})`);
