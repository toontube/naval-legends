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
// Card faces: every ship, ability and the back has a 744 x 1039 image, and each page uses its own.
const pngSize = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const abilities = JSON.parse(fs.readFileSync('src/data/cards/abilities.json', 'utf8'));
for (const img of [...ships.map((s) => s.id), ...abilities.map((a) => `ability-${a.id}`), 'back']) {
  const f = `public/images/cards/render/${img}.png`;
  if (!fs.existsSync(f)) { fail.push(`missing image ${f}`); continue; }
  if (pngSize(f).join('x') !== '744x1039') fail.push(`wrong size ${f}`);
}
for (const s of ships) if (!fs.readFileSync(`dist/cards/${s.id}/index.html`, 'utf8').includes(`/images/cards/render/${s.id}.png`)) fail.push(`${s.id} page lacks its card image`);
for (const a of abilities) if (!fs.readFileSync(`dist/cards/${a.id}/index.html`, 'utf8').includes(`/images/cards/render/ability-${a.id}.png`)) fail.push(`${a.id} page lacks its card image`);
// Card text on the site matches the card face.
const page = (id) => unescape(fs.readFileSync(`dist/cards/${id}/index.html`, 'utf8'));
if (!page('hms-belfast').includes('6 tubes (3+3)')) fail.push('belfast torpedoes not "6 tubes (3+3)"');
if (!page('uss-fletcher').includes('10 tubes')) fail.push('fletcher torpedoes not "10 tubes"');
if (!page('hms-warspite').includes('Queen Elizabeth-class BB') || !page('prinz-eugen').includes('Hipper-class heavy cruiser')) fail.push('short class lines missing');
if (!/<dt>UH<\/dt>|>UH</.test(fs.readFileSync('dist/cards/glossary/index.html', 'utf8'))) fail.push('glossary has no UH entry');
if (!fs.readFileSync('dist/cards/print-and-play/index.html', 'utf8').includes('href="/downloads/tin-cans-and-titans-print-and-play-set-01.pdf"')) fail.push('print-and-play does not link the PDF');
// Design pass: new pages, share images, the reference sheet, no placeholders left.
for (const p of ['compare', 'stats']) if (!fs.existsSync(`dist/cards/${p}/index.html`)) fail.push(`missing /cards/${p}/`);
for (const s of ships) if (!page(s.id).includes(`property="og:image" content="https://brvzulu.com/images/cards/render/${s.id}.png"`)) fail.push(`${s.id}: og:image is not its card`);
if (!fs.existsSync('public/downloads/tin-cans-and-titans-reference.pdf')) fail.push('reference sheet PDF missing');
for (const f of walk('dist/cards')) if (/coming soon|video-slot/i.test(fs.readFileSync(f, 'utf8'))) fail.push(`placeholder left in ${f}`);
if (!walk('dist/_astro').some((f) => f.endsWith('.js') && fs.readFileSync(f, 'utf8').includes('tin-cans-titans'))) fail.push('signup not tagged tin-cans-titans');
// The game is not WW2-only: section pages (not ship facts) must not frame it by one war.
for (const p of ['', 'how-to-play', 'rules', 'glossary', 'faq', 'print-and-play', 'compare', 'stats', 'retailers']) {
  const f = `dist/cards/${p ? p + '/' : ''}index.html`;
  const main = (fs.readFileSync(f, 'utf8').split('<main')[1] ?? '').split('</main>')[0];
  const head = fs.readFileSync(f, 'utf8').split('</head>')[0];
  if (/WW2|WWII|World War|Second World/i.test(main + head)) fail.push(`war framing in /cards/${p}`);
}
// Retailer page: exists, tagged, and makes no price, date or partner promises.
const rp = 'dist/cards/retailers/index.html';
if (!fs.existsSync(rp)) fail.push('missing /cards/retailers/');
else {
  const html = fs.readFileSync(rp, 'utf8');
  // Only the page's own <main>: the site-wide banner and footer carry other dates.
  const rt = (html.split('<main')[1] ?? '').split('</main>')[0].replace(/<script[\s\S]*?<\/script>/g, '');
  if (!html.includes('noindex')) fail.push('retailers not noindex');
  if (/[$€£]\s?\d|\b20\d\d\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d/.test(rt)) fail.push('retailers page shows a price or date');
  if (!rt.includes('Distribution partners to be announced')) fail.push('retailers distributor line missing');
  if (!/planned/i.test(rt)) fail.push('retailers promo/kit not marked planned');
}
if (!walk('dist/_astro').concat(['dist/cards/retailers/index.html']).some((f) => fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes('retailer-application'))) fail.push('retailer form not tagged retailer-application');
if (fail.length) { console.error(fail.join('\n')); process.exit(1); }
console.log(`ok: ${Object.keys(backs).length} ship pages, abilities, rules, glossary and print-and-play checked`);
