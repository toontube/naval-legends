// Run after copying new card renders: node scripts/card-webp.mjs
// Writes a full-size .webp next to each card PNG in public/images/cards/render/ and a 480px .webp
// in render/sm/, plus a .webp of the /tin-cans-and-titans wordmark. The PNGs stay as the fallback.
import sharp from 'sharp';
import fs from 'node:fs';
const dir = 'public/images/cards/render';
fs.mkdirSync(`${dir}/sm`, { recursive: true });
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.png'))) {
  const id = f.slice(0, -4);
  await sharp(`${dir}/${f}`).webp({ quality: 86 }).toFile(`${dir}/${id}.webp`);
  await sharp(`${dir}/${f}`).resize({ width: 480 }).webp({ quality: 82 }).toFile(`${dir}/sm/${id}.webp`);
}
await sharp('public/images/cards/wordmark.png').webp({ quality: 90 }).toFile('public/images/cards/wordmark.webp');
console.log('done');
