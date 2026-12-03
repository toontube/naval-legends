// Builds the two downloads for /cards with headless Chrome:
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

const [what, arg] = process.argv.slice(2);

if (what === 'rules') rules();
else if (what === 'pnp') await pnp(arg);
else throw new Error('usage: make-pdfs.mjs rules | pnp <cardsDir>');
