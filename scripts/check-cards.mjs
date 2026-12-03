// Run after `npm run build`: node scripts/check-cards.mjs
// Checks every card page has its exact story, noindex, no dashes, and /tin-cans-and-titans/ is out of the sitemap.
import fs from 'node:fs';
const backs = JSON.parse(fs.readFileSync('src/data/cards/backs.json', 'utf8'));
const unescape = (h) => h.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const fail = [];
for (const [id, text] of Object.entries(backs)) {
  const f = `dist/tin-cans-and-titans/${id}/index.html`;
  if (!fs.existsSync(f)) { fail.push(`missing page ${id}`); continue; }
  if (!unescape(fs.readFileSync(f, 'utf8')).includes(text)) fail.push(`story differs ${id}`);
}
for (const f of walk('dist/tin-cans-and-titans')) {
  const h = fs.readFileSync(f, 'utf8');
  if (!h.includes('noindex')) fail.push(`no noindex ${f}`);
  if (/[—–]/.test(h.replace(/<script[\s\S]*?<\/script>/g, ''))) fail.push(`dash in ${f}`);
}
const ships = JSON.parse(fs.readFileSync('src/data/cards/ships.json', 'utf8'));
for (const a of JSON.parse(fs.readFileSync('src/data/cards/abilities.json', 'utf8'))) {
  const f = `dist/tin-cans-and-titans/${a.id}/index.html`;
  if (!fs.existsSync(f)) { fail.push(`missing ability page ${a.id}`); continue; }
  const h = fs.readFileSync(f, 'utf8');
  for (const s of ships) if (s.ab.includes(a.name) !== h.includes(`href="/tin-cans-and-titans/${s.id}/"`)) fail.push(`${a.id}: ship list wrong for ${s.id}`);
}
for (const p of ['rules', 'glossary', 'print-and-play', 'how-to-play', 'faq']) if (!fs.existsSync(`dist/tin-cans-and-titans/${p}/index.html`)) fail.push(`missing /tin-cans-and-titans/${p}/`);
const rules = fs.readFileSync('dist/tin-cans-and-titans/rules/index.html', 'utf8');
if (!rules.includes('Submarine rules are not written yet') || !rules.includes('rangeband damage table is empty')) fail.push('rules gaps not marked Coming soon');
if (fs.readFileSync('dist/sitemap-0.xml', 'utf8').includes('/tin-cans-and-titans/')) fail.push('cards in sitemap');
// Card faces: every ship, ability and the back has a 744 x 1039 image, and each page uses its own.
const pngSize = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const abilities = JSON.parse(fs.readFileSync('src/data/cards/abilities.json', 'utf8'));
for (const img of [...ships.map((s) => s.id), ...abilities.map((a) => `ability-${a.id}`), 'back']) {
  const f = `public/images/cards/render/${img}.png`;
  if (!fs.existsSync(f)) { fail.push(`missing image ${f}`); continue; }
  if (pngSize(f).join('x') !== '744x1039') fail.push(`wrong size ${f}`);
}
for (const s of ships) if (!fs.readFileSync(`dist/tin-cans-and-titans/${s.id}/index.html`, 'utf8').includes(`/images/cards/render/${s.id}.png`)) fail.push(`${s.id} page lacks its card image`);
for (const a of abilities) if (!fs.readFileSync(`dist/tin-cans-and-titans/${a.id}/index.html`, 'utf8').includes(`/images/cards/render/ability-${a.id}.png`)) fail.push(`${a.id} page lacks its card image`);
// Card text on the site matches the card face.
const page = (id) => unescape(fs.readFileSync(`dist/tin-cans-and-titans/${id}/index.html`, 'utf8'));
if (!page('hms-belfast').includes('6 tubes (3+3)')) fail.push('belfast torpedoes not "6 tubes (3+3)"');
if (!page('uss-fletcher').includes('10 tubes')) fail.push('fletcher torpedoes not "10 tubes"');
if (!page('hms-warspite').includes('Queen Elizabeth-class BB') || !page('prinz-eugen').includes('Hipper-class heavy cruiser')) fail.push('short class lines missing');
if (!/<dt>UH<\/dt>|>UH</.test(fs.readFileSync('dist/tin-cans-and-titans/glossary/index.html', 'utf8'))) fail.push('glossary has no UH entry');
if (!fs.readFileSync('dist/tin-cans-and-titans/print-and-play/index.html', 'utf8').includes('href="/downloads/tin-cans-and-titans-print-and-play-set-01.pdf"')) fail.push('print-and-play does not link the PDF');
// Design pass: new pages, share images, the reference sheet, no placeholders left.
for (const p of ['compare', 'stats']) if (!fs.existsSync(`dist/tin-cans-and-titans/${p}/index.html`)) fail.push(`missing /tin-cans-and-titans/${p}/`);
for (const s of ships) if (!page(s.id).includes(`property="og:image" content="https://brvzulu.com/images/cards/render/${s.id}.png"`)) fail.push(`${s.id}: og:image is not its card`);
if (!fs.existsSync('public/downloads/tin-cans-and-titans-reference.pdf')) fail.push('reference sheet PDF missing');
for (const f of walk('dist/tin-cans-and-titans')) if (/coming soon|video-slot/i.test(fs.readFileSync(f, 'utf8'))) fail.push(`placeholder left in ${f}`);
if (!walk('dist/_astro').some((f) => f.endsWith('.js') && fs.readFileSync(f, 'utf8').includes('tin-cans-titans'))) fail.push('signup not tagged tin-cans-titans');
// The game is not WW2-only: section pages (not ship facts) must not frame it by one war.
for (const p of ['', 'how-to-play', 'rules', 'glossary', 'faq', 'print-and-play', 'compare', 'stats', 'retailers', 'special', 'quickstart', 'fleet']) {
  const f = `dist/tin-cans-and-titans/${p ? p + '/' : ''}index.html`;
  const main = (fs.readFileSync(f, 'utf8').split('<main')[1] ?? '').split('</main>')[0];
  const head = fs.readFileSync(f, 'utf8').split('</head>')[0];
  if (/WW2|WWII|World War|Second World/i.test(main + head)) fail.push(`war framing in /tin-cans-and-titans/${p}`);
}
// Retailer page: exists, tagged, and makes no price, date or partner promises.
const rp = 'dist/tin-cans-and-titans/retailers/index.html';
if (!fs.existsSync(rp)) fail.push('missing /tin-cans-and-titans/retailers/');
else {
  const html = fs.readFileSync(rp, 'utf8');
  // Only the page's own <main>: the site-wide banner and footer carry other dates.
  const rt = (html.split('<main')[1] ?? '').split('</main>')[0].replace(/<script[\s\S]*?<\/script>/g, '');
  if (!html.includes('noindex')) fail.push('retailers not noindex');
  if (/[$€£]\s?\d|\b20\d\d\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d/.test(rt)) fail.push('retailers page shows a price or date');
  if (!rt.includes('Distribution partners to be announced')) fail.push('retailers distributor line missing');
  if (!/planned/i.test(rt)) fail.push('retailers promo/kit not marked planned');
}
if (!walk('dist/_astro').concat(['dist/tin-cans-and-titans/retailers/index.html']).some((f) => fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes('retailer-application'))) fail.push('retailer form not tagged retailer-application');
// Special cards: every design shown once with its qty badge and the rules text exactly as Drachinifel wrote it.
const specials = JSON.parse(fs.readFileSync('src/data/cards/special-cards.json', 'utf8'));
const sp = 'dist/tin-cans-and-titans/special/index.html';
if (!fs.existsSync(sp)) fail.push('missing /tin-cans-and-titans/special/');
else {
  const h = unescape(fs.readFileSync(sp, 'utf8'));
  if ((h.match(/class="sc"/g) ?? []).length !== specials.length) fail.push(`special page shows ${(h.match(/class="sc"/g) ?? []).length} of ${specials.length} designs`);
  const sid = (c) => `${c.nation}-${c.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  for (const c of specials) if (!(h.split(`id="${sid(c)}"`)[1] ?? '').split('</li>')[0].includes(`>x${c.qty}<`)) fail.push(`qty badge wrong: ${c.nation} ${c.name}`);
  for (const c of specials) if (!h.includes(`>${c.text}<`) || !h.includes(`>${c.name}<`)) fail.push(`special text differs: ${c.nation} ${c.name}`);
  // Typos fixed with Max's OK (CARD-GAME/rules/typo-fixes.md); they must not come back.
  for (const t of ['cannont', 'Brittania', 'becoms', "it's AA", 'may combined', 'targets ships', 'opponents hand', 'range band', 'Target Ship', 'target Ship']) if (h.includes(t)) fail.push(`special page still has typo "${t}"`);
  for (const n of ['USA', 'UK', 'Germany', 'Japan', 'Universal']) if (!h.includes(`<option value="${n}"`)) fail.push(`special nation filter lacks ${n}`);
}
// Quickstart: matched fleets, linked from print-and-play and How it works, PDF present.
const qp = 'dist/tin-cans-and-titans/quickstart/index.html';
if (!fs.existsSync(qp)) fail.push('missing /tin-cans-and-titans/quickstart/');
else {
  const h = fs.readFileSync(qp, 'utf8');
  const sum = (ids) => ids.reduce((t, id) => t + ships.find((s) => s.id === id).cost, 0);
  if (sum(['uss-iowa', 'hms-belfast', 'uss-fletcher']) !== sum(['bismarck', 'prinz-eugen', 'yukikaze'])) fail.push('quickstart fleets not equal cost');
  for (const id of ['uss-iowa', 'hms-belfast', 'uss-fletcher', 'bismarck', 'prinz-eugen', 'yukikaze']) if (!h.includes(`href="/tin-cans-and-titans/${id}/"`)) fail.push(`quickstart lacks ${id}`);
  if (!h.includes('href="/downloads/tin-cans-and-titans-quickstart.pdf"') || !fs.existsSync('public/downloads/tin-cans-and-titans-quickstart.pdf')) fail.push('quickstart PDF missing or unlinked');
  for (const f of ['print-and-play/index.html', 'index.html', 'how-to-play/index.html']) if (!fs.readFileSync(`dist/tin-cans-and-titans/${f}`, 'utf8').includes('href="/tin-cans-and-titans/quickstart/"')) fail.push(`${f} does not link the quickstart`);
}
// What's in the box: per-nation counts from the JSON, marked planned.
{
  const h = fs.readFileSync('dist/tin-cans-and-titans/index.html', 'utf8');
  const box = (h.split('id="box-h"')[1] ?? '').split('</section>')[0];
  if (!/planned/i.test(box)) fail.push('box section not marked planned');
  for (const n of ['USA', 'UK', 'Germany', 'Japan', 'Universal']) {
    const total = specials.filter((c) => c.nation === n).reduce((t, c) => t + c.qty, 0);
    if (!box.includes(`${n} special cards</a>: ${total} cards`)) fail.push(`box count wrong for ${n} (want ${total})`);
  }
  for (const f of ['navy', 'era']) if (!h.includes(`id="${f}"`)) fail.push(`gallery lacks ${f} filter`);
  for (const s of ships) if (!h.includes(`data-era="${s.fit.match(/\d{3}/)[0]}0s"`)) fail.push(`no era tag for ${s.id}`);
}
// Fleet builder: page exists, cap is shown as prototype, catalog JSON cannot break out of its script tag.
const fp = 'dist/tin-cans-and-titans/fleet/index.html';
if (!fs.existsSync(fp)) fail.push('missing /tin-cans-and-titans/fleet/');
else {
  const h = fs.readFileSync(fp, 'utf8');
  if (!h.includes('of 30 points') || !/prototype cap/.test(h)) fail.push('fleet cap not shown as prototype');
  const cat = (h.split('id="catalog">')[1] ?? '').split('</script>')[0];
  try { if (JSON.parse(cat).length !== ships.length + specials.length) fail.push('fleet catalog size wrong'); } catch { fail.push('fleet catalog not valid JSON'); }
}
// Production: /tin-cans-and-titans/ is blocked for every robots.txt group and linked from no page outside /tin-cans-and-titans/.
{
  const robots = fs.readFileSync('dist/robots.txt', 'utf8');
  const groups = robots.split(/^User-agent:/m).slice(1);
  if (!groups.length || groups.some((g) => !/^Disallow: \/tin-cans-and-titans\/$/m.test(g))) fail.push('robots.txt: a group does not disallow /tin-cans-and-titans/');
  for (const f of walk('dist')) if (f.endsWith('.html') && !f.startsWith('dist/tin-cans-and-titans/') && /href="(https:\/\/brvzulu\.com)?\/tin-cans-and-titans\//.test(fs.readFileSync(f, 'utf8'))) fail.push(`${f} links to /tin-cans-and-titans/`);
}
// Renamed from /cards/: canonical + og:url point at the new path, old paths redirect permanently.
for (const f of walk('dist/tin-cans-and-titans')) if (f.endsWith('.html')) {
  const h = fs.readFileSync(f, 'utf8'), url = `https://brvzulu.com/${f.slice(5).replace(/index\.html$/, '')}`;
  if (!h.includes(`rel="canonical" href="${url}"`) || !h.includes(`property="og:url" content="${url}"`)) fail.push(`canonical/og:url wrong in ${f}`);
  if (/href="\/cards\//.test(h)) fail.push(`old /cards/ link in ${f}`);
}
if (fs.existsSync('dist/cards')) fail.push('dist/cards still built');
{
  const r = JSON.parse(fs.readFileSync('vercel.json', 'utf8')).redirects ?? [];
  if (!r.some((x) => x.source === '/cards/:path(.*)' && x.destination === '/tin-cans-and-titans/:path' && x.permanent)) fail.push('no permanent /cards/* redirect');
}
if (fail.length) { console.error(fail.join('\n')); process.exit(1); }
console.log(`ok: ${Object.keys(backs).length} ship pages, abilities, rules, glossary and print-and-play checked`);
