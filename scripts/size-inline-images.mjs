// Adds width/height (from the real file) to every <img src="/images/..."> in story markdown that
// lacks them, so the browser reserves space and the page does not jump (CLS). Idempotent.
// Run: node scripts/size-inline-images.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const dir = 'src/content/stories';
const size = (p) => {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', p], { encoding: 'utf8' });
  return [...out.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => m[1]);
};
let changed = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
  const path = `${dir}/${f}`;
  const src = fs.readFileSync(path, 'utf8');
  const next = src.replace(/<img src="(\/images\/[^"]+)"((?:(?!width=)[^>])*?)\s*\/?>/g, (tag, url, rest) => {
    if (/\bwidth=/.test(tag)) return tag;
    const [w, h] = size(`public${url}`);
    changed++;
    return `<img src="${url}"${rest} width="${w}" height="${h}" loading="lazy" decoding="async" />`;
  });
  if (next !== src) fs.writeFileSync(path, next);
}
console.log(`sized ${changed} images`);
