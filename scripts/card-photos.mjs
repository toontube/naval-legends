// Run after adding a ship photo to public/images/cards/photo/ or changing the Drachinifel logo:
//   node scripts/card-photos.mjs
// Ship photos: writes <name>-800.webp, <name>-1280.webp and <name>.webp (full width) next to the
// JPEG, and records each photo's pixel size in src/data/card-photos.json so the page can set
// width/height (no layout shift) and a matching srcset. The JPEG stays as the fallback.
// Drachinifel logo: shown at 96 CSS px, so 96/192/288 px WebP plus a 288 px PNG fallback.
import sharp from 'sharp';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dir = 'public/images/cards/photo';
const WIDTHS = [800, 1280];
const dims = {};
for (const f of (await readdir(dir)).sort()) {
  if (!/\.jpe?g$/i.test(f)) continue;
  const name = f.replace(/\.jpe?g$/i, '');
  const src = path.join(dir, f);
  const { width, height } = await sharp(src).metadata();
  const widths = WIDTHS.filter((w) => w < width);
  for (const w of widths) await sharp(src).resize({ width: w }).webp({ quality: 80 }).toFile(path.join(dir, `${name}-${w}.webp`));
  await sharp(src).webp({ quality: 80 }).toFile(path.join(dir, `${name}.webp`));
  dims[name] = { width, height, widths };
}
await writeFile('src/data/card-photos.json', JSON.stringify(dims, null, 2) + '\n');

const logo = 'public/images/cards/drach-logo.png';
const input = await sharp(logo).toBuffer();
for (const w of [96, 192, 288]) await sharp(input).resize({ width: w }).webp({ quality: 85 }).toFile(`public/images/cards/drach-logo-${w}.webp`);
const { width: lw } = await sharp(input).metadata();
if (lw > 288) await writeFile(logo, await sharp(input).resize({ width: 288 }).png({ compressionLevel: 9, palette: true }).toBuffer());
console.log(dims);
