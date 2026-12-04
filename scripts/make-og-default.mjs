// Builds public/images/og-default.jpg (1200x630), the share image for every page without its own
// (home, stories, about, topics, 404). Run: node scripts/make-og-default.mjs
// Navy and brass, the Z flag from favicon.svg, the Playfair "Bravo Zulu" wordmark from the nav.
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const font = (f) => fs.readFileSync(`src/fonts/${f}`);
const flag = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100"><polygon fill="#F2B705" points="0,0 120,0 63,48.5"/><polygon fill="#C8102E" points="0,100 63,48.5 120,100"/><polygon fill="#141414" points="0,0 63,48.5 0,100"/><polygon fill="#1D50AD" points="120,0 90,50 120,100 63,48.5"/></svg>',
).toString('base64')}`;
const BRASS = '#c9a24a';
const el = (type, style, children) => ({ type, props: { style, children } });

const svg = await satori(
  el('div', {
    width: '1200px', height: '630px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    background: 'linear-gradient(135deg, #0a1628 0%, #0f2240 55%, #0a1628 100%)', border: `14px solid ${BRASS}`,
  }, [
    { type: 'img', props: { src: flag, width: 168, height: 140, style: { marginBottom: '36px' } } },
    el('div', { fontFamily: 'Playfair Display', fontSize: '120px', color: '#ffffff', lineHeight: 1 }, 'Bravo Zulu'),
    el('div', { width: '420px', height: '3px', background: BRASS, margin: '34px 0 30px' }, ''),
    el('div', { fontFamily: 'Lora', fontSize: '34px', color: '#e8e2d0' }, 'One true naval history story, every day.'),
    el('div', { fontFamily: 'Inter', fontSize: '24px', color: BRASS, letterSpacing: '0.2em', marginTop: '40px' }, 'BRVZULU.COM'),
  ]),
  {
    width: 1200, height: 630,
    fonts: [
      { name: 'Playfair Display', data: font('PlayfairDisplay-Bold.woff'), weight: 700, style: 'normal' },
      { name: 'Lora', data: font('Lora-Regular.woff'), weight: 400, style: 'normal' },
      { name: 'Inter', data: font('Inter-Medium.woff'), weight: 500, style: 'normal' },
    ],
  },
);
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
const tmp = 'public/images/og-default.png';
fs.writeFileSync(tmp, png);
// JPEG at the path the pages already reference (macOS sips; any converter works).
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '88', tmp, '--out', 'public/images/og-default.jpg'], { stdio: 'ignore' });
fs.unlinkSync(tmp);
console.log('wrote public/images/og-default.jpg');
