// Builds the two downloads for /tin-cans-and-titans with headless Chrome:
//   node scripts/make-pdfs.mjs rules        -> public/downloads/tin-cans-and-titans-rules.pdf
//   node scripts/make-pdfs.mjs pnp <cardsDir> -> public/downloads/tin-cans-and-titans-print-and-play-set-01.pdf
// pnp reads the 15 fronts (01-*.png .. 15-*.png, no -bleed) and back.png from the top of <cardsDir>.
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tct-pdf-'));
const toPdf = (html, out) => {
  const file = path.join(tmp, 'page.html');
  fs.writeFileSync(file, html);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${path.resolve(out)}`, `file://${file}`], { stdio: 'ignore' });
  console.log(`wrote ${out}`);
};

function rules() {
  const read = (f) => fs.readFileSync(`src/data/cards/${f}`, 'utf8').replace(/<a href="[^"]*">([^<]*)<\/a>/g, '$1');
  toPdf(`<!doctype html><meta charset="utf-8"><style>
    @page{size:A4;margin:18mm}body{font:10.5pt/1.5 Georgia,serif;color:#111}h1{font:700 22pt Georgia,serif;margin:0}h2{font:700 16pt Georgia,serif;margin-top:0;page-break-before:always}
    h3{font:700 12pt Helvetica,Arial,sans-serif;margin:14pt 0 4pt}h4{font:700 10.5pt Helvetica,Arial,sans-serif}table{border-collapse:collapse;margin:6pt 0}th,td{border:1px solid #999;padding:3pt 6pt;text-align:center}
    .soon{border-left:3px solid #2563eb;padding:4pt 8pt;background:#eef2ff}.cover{height:240mm;display:flex;flex-direction:column;justify-content:center}</style>
    <div class="cover"><h1>TIN CANS &amp; TITANS</h1><p>Rules: Basic and Advanced. Prototype, set 01.</p><p>A MOZUMA game made with Drachinifel.</p></div>
    <h2>Basic rules</h2>${read('rules-basic.html')}<h2>Advanced rules</h2>${read('rules-advanced.html')}`, 'public/downloads/tin-cans-and-titans-rules.pdf');
}

// Poker size 63 x 88 mm, 3 x 3 per sheet, cards butted so one cut serves two cards.
// Page is 210 x 279.4 mm (A4 width, Letter height): the grid prints at 100% on A4 and on US Letter.
// Crop marks sit outside the grid on every cut line. Each fronts sheet is followed by its backs
// sheet, mirrored left to right so it lines up when duplexed on the long edge.
const CW = 63, CH = 88, PW = 210, PH = 279.4, GX = (PW - 3 * CW) / 2, GY = (PH - 3 * CH) / 2;
const sheetSlots = (n) => Array.from({ length: n }, (_, i) => ({ col: i % 3, row: Math.floor(i / 3) }));
const mirror = ({ col, row }) => ({ col: 2 - col, row });
function sheetHtml(cards, label) {
  const img = ({ src, col, row }) => `<img src="file://${src}" style="left:${GX + col * CW}mm;top:${GY + row * CH}mm">`;
  const marks = [];
  for (let k = 0; k <= 3; k++) {
    const x = GX + k * CW, y = GY + k * CH;
    marks.push(`<i style="left:${x}mm;top:${GY - 6}mm;width:.2mm;height:5mm"></i>`, `<i style="left:${x}mm;top:${GY + 3 * CH + 1}mm;width:.2mm;height:5mm"></i>`);
    marks.push(`<i style="top:${y}mm;left:${GX - 6}mm;height:.2mm;width:5mm"></i>`, `<i style="top:${y}mm;left:${GX + 3 * CW + 1}mm;height:.2mm;width:5mm"></i>`);
  }
  return `<div class="s">${cards.map(img).join('')}${marks.join('')}<div class="l">${label}</div></div>`;
}
// Cards go into the PDF as 300 dpi JPEG (quality 92) instead of PNG: about a third of the size, no visible loss.
const asJpeg = async (src) => { const out = path.join(tmp, path.basename(src, '.png') + '.jpg'); await sharp(src).flatten({ background: '#fff' }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toFile(out); return out; };
async function pnp(dir) {
  if (!dir) throw new Error('pass the cards directory');
  // Top level only: skips _old-v1/, _pre-steel/, full-set.png and every -bleed file.
  const fronts = fs.readdirSync(dir).filter((f) => /^\d\d-[a-z0-9-]+\.png$/.test(f) && !f.endsWith('-bleed.png')).sort();
  if (fronts.length !== 15) throw new Error(`expected 15 fronts, found ${fronts.length}`);
  if (!fs.existsSync(path.resolve(dir, 'back.png'))) throw new Error('back.png missing');
  const back = await asJpeg(path.resolve(dir, 'back.png'));
  const jpg = {};
  for (const f of fronts) jpg[f] = await asJpeg(path.resolve(dir, f));
  const sheets = [];
  const total = Math.ceil(fronts.length / 9);
  for (let i = 0, n = 1; i < fronts.length; i += 9, n++) {
    const slots = sheetSlots(fronts.slice(i, i + 9).length);
    sheets.push(sheetHtml(fronts.slice(i, i + 9).map((f, j) => ({ src: jpg[f], ...slots[j] })), `Tin Cans &amp; Titans. Prototype, set 01. Fronts ${n} of ${total}. Print at 100% (actual size), A4 or US Letter.`));
    sheets.push(sheetHtml(slots.map((s) => ({ src: back, ...mirror(s) })), `Backs ${n} of ${total}. Print on the reverse of fronts ${n}, flip on the long edge.`));
  }
  toPdf(`<!doctype html><meta charset="utf-8"><style>
    @page{size:${PW}mm ${PH}mm;margin:0}body{margin:0;font:7pt Helvetica,Arial,sans-serif}
    .s{width:${PW}mm;height:${PH}mm;position:relative;overflow:hidden;page-break-after:always}
    .s img{position:absolute;width:${CW}mm;height:${CH}mm}.s i{position:absolute;background:#000}
    .l{position:absolute;left:${GX - 4}mm;top:${PH / 2}mm;transform:translate(-50%,-50%) rotate(-90deg);white-space:nowrap;color:#555}</style>
    ${sheets.join('')}`, 'public/downloads/tin-cans-and-titans-print-and-play-set-01.pdf');
}

// One-page table reference (Basic game): turn order, PEN vs ARM, torpedo dodge, abilities, card fields.
// Ability text comes from src/data/cards/abilities.json so it always matches the cards.
function ref() {
  const ab = JSON.parse(fs.readFileSync('src/data/cards/abilities.json', 'utf8'));
  const L = ['UH', 'VH', 'H', 'M', 'L', 'VL'];
  const sign = (v) => (v > 0 ? `+${v}` : String(v));
  const table = `<table><tr><th>PEN \\ ARM</th>${L.map((a) => `<th>${a}</th>`).join('')}</tr>${L.map((g, gi) => `<tr><th>${g}</th>${L.map((_a, ai) => `<td>${sign(ai - gi - 1)}</td>`).join('')}</tr>`).join('')}</table>`;
  toPdf(`<!doctype html><meta charset="utf-8"><style>
    @page{size:210mm 279.4mm;margin:12mm}body{font:8.6pt/1.4 Helvetica,Arial,sans-serif;color:#111;margin:0}
    h1{font:700 15pt Georgia,serif;margin:0 0 2pt}.sub{color:#555;margin:0 0 8pt}h2{font:700 9.5pt Helvetica,Arial,sans-serif;text-transform:uppercase;letter-spacing:.06em;border-bottom:1.2pt solid #111;padding-bottom:2pt;margin:9pt 0 4pt}
    .cols{columns:2;column-gap:9mm}section{break-inside:avoid}ol,ul{margin:0;padding-left:13pt}li{margin:1.5pt 0}
    table{border-collapse:collapse;margin:3pt 0}th,td{border:.6pt solid #888;padding:1.5pt 5pt;text-align:center;font-variant-numeric:tabular-nums}th{background:#eee}
    dt{font-weight:700;margin-top:3pt}dd{margin:0}.f{position:fixed;bottom:0;left:0;right:0;color:#777;font-size:7pt}</style>
    <h1>TIN CANS &amp; TITANS · Reference</h1><p class="sub">Basic game, set 01 prototype. Keep this next to the table.</p>
    <div class="cols">
    <section><h2>Your turn</h2><ol>
      <li>Gain resources equal to the turn number (max 12). Unspent resources are lost at the end of the turn.</li>
      <li>Play cards: pay the cost top left. Ships enter your Long band.</li>
      <li>Activate ships: 1 resource each. Not on the turn a ship was played.</li>
      <li>An activated ship may move, then fire.</li></ol></section>
    <section><h2>Move</h2><ul><li>SPD 1 to 3: one band. SPD 4 to 6: up to two.</li><li>You can't move into a band that holds an enemy ship.</li></ul></section>
    <section><h2>Fire</h2><ul><li>Main battery reaches any band. Range S reaches only the next band.</li><li>Secondary battery reaches only the next band.</li><li>Damage = calibre + the PEN vs ARM number below.</li></ul>${table}</section>
    <section><h2>Torpedoes</h2><ul><li>Single use. Move one band a turn for two turns, then leave play.</li><li>Target dodges each on: SPD 1 to 3: 6+ · SPD 4 to 6: 5+ · SPD 7+: 4+.</li><li>Hit: 1D6 from a ship or submarine, 1D3 from an aircraft.</li></ul></section>
    <section><h2>Aircraft</h2><ul><li>Move any number of bands. Enemy fighters cancel one for one.</li><li>Each survivor attacks once, then leaves. Target AA and friendly fighters in the band reduce the damage.</li></ul></section>
    <section><h2>Winning</h2><p>Run your opponent out of cards, or hold the enemy Long band for 2 turns.</p></section>
    <section><h2>Abilities (draft)</h2><dl>${ab.map((a) => `<dt>${a.name}</dt><dd>${a.rules.join(' ')}</dd>`).join('')}</dl></section>
    <section><h2>Card fields</h2><dl><dt>SPD</dt><dd>Speed, bands moved.</dd><dt>ARM</dt><dd>Armour, UH (heaviest) to VL.</dd><dt>PEN</dt><dd>Gun penetration, read against ARM.</dd><dt>AA</dt><dd>Cuts aircraft damage.</dd><dt>TDS</dt><dd>Torpedo defence, Advanced game only.</dd><dt>AC</dt><dd>Accuracy range, Advanced game only.</dd><dt>Pips</dt><dd>How many bands a battery reaches.</dd></dl></section>
    </div><p class="f">brvzulu.com/tin-cans-and-titans · Rules are a prototype and will change.</p>`, 'public/downloads/tin-cans-and-titans-reference.pdf');
}

// One page, same source as /tin-cans-and-titans/quickstart/ (src/data/cards/quickstart.html).
function quickstart() {
  toPdf(`<!doctype html><meta charset="utf-8"><style>
    @page{size:A4;margin:12mm}body{font:9.6pt/1.4 Helvetica,Arial,sans-serif;color:#111}h1{font:700 17pt Georgia,serif;margin:0 0 2pt}h2{font:700 11.5pt Georgia,serif;margin:9pt 0 3pt}
    ol{margin:0;padding-left:16pt}li{margin:2pt 0}p{margin:3pt 0}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:2pt 5pt;text-align:left}.qs-note,.f{color:#555;font-size:8.5pt}</style>
    <h1>TIN CANS &amp; TITANS · Quickstart</h1><p>Your first battle: two matched fleets of three ships. A MOZUMA game, rules by Drachinifel.</p>
    ${fs.readFileSync('src/data/cards/quickstart.html', 'utf8')}<p class="f">brvzulu.com/tin-cans-and-titans/quickstart · Prototype, set 01.</p>`, 'public/downloads/tin-cans-and-titans-quickstart.pdf');
}

const [what, arg] = process.argv.slice(2);

if (what === 'rules') rules();
else if (what === 'ref') ref();
else if (what === 'quickstart') quickstart();
else if (what === 'pnp') await pnp(arg);
else throw new Error('usage: make-pdfs.mjs rules | ref | quickstart | pnp <cardsDir>');
