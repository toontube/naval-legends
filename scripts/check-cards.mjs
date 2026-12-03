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
if (fs.readFileSync('dist/sitemap-0.xml', 'utf8').includes('/cards/')) fail.push('cards in sitemap');
if (fail.length) { console.error(fail.join('\n')); process.exit(1); }
console.log(`ok: ${Object.keys(backs).length} card pages checked`);
