// Run after `npm run build`: node scripts/check-cards.mjs
// Checks every card page has its exact story, noindex, no dashes, and /cards/ is out of the sitemap.
import fs from 'node:fs';
const backs = JSON.parse(fs.readFileSync('src/data/cards/backs.json', 'utf8'));
const unescape = (h) => h.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const fail = [];
for (const [id, text] of Object.entries(backs)) {
  const f = `dist/cards/${id}/index.html`;
  if (!fs.existsSync(f)) { fail.push(`missing page ${id}`); continue; }
  if (!unescape(fs.readFileSync(f, 'utf8')).includes(text)) fail.push(`story differs ${id}`);
}
for (const f of walk('dist/cards')) {
  const h = fs.readFileSync(f, 'utf8');
  if (!h.includes('noindex')) fail.push(`no noindex ${f}`);
  if (/[—–]/.test(h.replace(/<script[\s\S]*?<\/script>/g, ''))) fail.push(`dash in ${f}`);
}
const ships = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8'));
for (const a of JSON.parse(fs.readFileSync('src/data/cards/abilities.json', 'utf8'))) {
  const f = `dist/cards/${a.id}/index.html`;
  if (!fs.existsSync(f)) { fail.push(`missing ability page ${a.id}`); continue; }
  const h = fs.readFileSync(f, 'utf8');
  for (const s of ships) if (s.ab.includes(a.name) !== h.includes(`href="/cards/${s.id}/"`)) fail.push(`${a.id}: ship list wrong for ${s.id}`);
}
for (const p of ['rules', 'glossary', 'print-and-play', 'how-to-play', 'faq']) if (!fs.existsSync(`dist/cards/${p}/index.html`)) fail.push(`missing /cards/${p}/`);
const rules = fs.readFileSync('dist/cards/rules/index.html', 'utf8');
if (!rules.includes('Submarine rules are not written yet') || !rules.includes('rangeband damage table is empty')) fail.push('rules gaps not marked Coming soon');
if (fs.readFileSync('dist/sitemap-0.xml', 'utf8').includes('/cards/')) fail.push('cards in sitemap');
if (fail.length) { console.error(fail.join('\n')); process.exit(1); }
console.log(`ok: ${Object.keys(backs).length} ship pages, abilities, rules, glossary and print-and-play checked`);
