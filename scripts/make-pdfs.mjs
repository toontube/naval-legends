// Builds the two downloads for /cards with headless Chrome:
//   node scripts/make-pdfs.mjs rules        -> public/downloads/tin-cans-and-titans-rules.pdf
//   node scripts/make-pdfs.mjs pnp <cardsDir> -> public/downloads/tin-cans-and-titans-print-and-play-set-01.pdf
// pnp reads the 15 fronts (01-*.png .. 15-*.png, no -bleed) and back.png from <cardsDir>.
import { execFileSync } from 'node:child_process';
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

function pnp(dir) {
  if (!dir) throw new Error('pass the cards directory');
  const fronts = fs.readdirSync(dir).filter((f) => /^\d\d-.*\.png$/.test(f) && !f.includes('-bleed')).sort();
  if (fronts.length !== 15) throw new Error(`expected 15 fronts, found ${fronts.length}`);
  const back = path.resolve(dir, 'back.png');
  const img = (f) => `<div class="c"><img src="file://${path.resolve(dir, f)}"></div>`;
  const sheets = [];
  for (let i = 0; i < fronts.length; i += 9) sheets.push(fronts.slice(i, i + 9).map(img).join(''));
  sheets.push(Array(9).fill(`<div class="c"><img src="file://${back}"></div>`).join(''));
  // Poker size 63 x 88 mm, 3 x 3 on A4 with crop marks drawn outside each card.
  toPdf(`<!doctype html><meta charset="utf-8"><style>
    @page{size:A4;margin:0}body{margin:0;font:8pt Helvetica,Arial,sans-serif}
    .s{width:210mm;height:297mm;position:relative;page-break-after:always;display:grid;grid-template-columns:repeat(3,63mm);grid-auto-rows:88mm;gap:4mm;justify-content:center;align-content:center}
    .c{position:relative}.c img{width:63mm;height:88mm;display:block}
    .c::before,.c::after{content:"";position:absolute;inset:-2mm;border:0.2mm solid transparent;
      background:linear-gradient(#000,#000) 0 2mm/1.6mm .2mm no-repeat,linear-gradient(#000,#000) 2mm 0/.2mm 1.6mm no-repeat,
      linear-gradient(#000,#000) 100% 2mm/1.6mm .2mm no-repeat,linear-gradient(#000,#000) calc(100% - 2mm) 0/.2mm 1.6mm no-repeat,
      linear-gradient(#000,#000) 0 calc(100% - 2mm)/1.6mm .2mm no-repeat,linear-gradient(#000,#000) 2mm 100%/.2mm 1.6mm no-repeat,
      linear-gradient(#000,#000) 100% calc(100% - 2mm)/1.6mm .2mm no-repeat,linear-gradient(#000,#000) calc(100% - 2mm) 100%/.2mm 1.6mm no-repeat}
    .c::after{display:none}.l{position:absolute;bottom:8mm;left:0;right:0;text-align:center;color:#555}</style>
    ${sheets.map((s, i) => `<div class="s">${s}<div class="l">Tin Cans &amp; Titans. Prototype, set 01. ${i === sheets.length - 1 ? 'Card backs: print on the reverse of each front sheet.' : `Fronts, sheet ${i + 1}.`} Print at 100%.</div></div>`).join('')}`,
    'public/downloads/tin-cans-and-titans-print-and-play-set-01.pdf');
}

const [what, arg] = process.argv.slice(2);
if (what === 'rules') rules();
else if (what === 'pnp') pnp(arg);
else throw new Error('usage: make-pdfs.mjs rules | pnp <cardsDir>');
