// Card PNGs from scripts/tct-render-sheet-cards.py -> the .webp pair the game loads (full size + 480px in sm/).
// Usage: node scripts/tct-card-webp.mjs <png-dir>. Only the .webp files land in public/: the PNGs stay out of git.
import sharp from 'sharp';
import fs from 'node:fs';
const [src] = process.argv.slice(2);
if (!src) { console.error('usage: node scripts/tct-card-webp.mjs <png-dir>'); process.exit(2); }
const dir = 'public/images/cards/render';
fs.mkdirSync(`${dir}/sm`, { recursive: true });
const pngs = fs.readdirSync(src).filter((f) => f.endsWith('.png'));
for (const f of pngs) {
  const id = f.slice(0, -4);
  await sharp(`${src}/${f}`).webp({ quality: 86 }).toFile(`${dir}/${id}.webp`);
  await sharp(`${src}/${f}`).resize({ width: 480 }).webp({ quality: 82 }).toFile(`${dir}/sm/${id}.webp`);
}
console.log(`${pngs.length} cards -> ${dir}`);
