// Card tilt with depth (after designbookmark.com "Parallax Ticket", rebuilt for our cards).
// The pointer is tracked on the flat .t-tilt wrapper; the inner .t-tilt-card rotates on springs
// (tilt 220/18, glare 300/26, the reference values) and publishes --tilt-ox/--tilt-oy so the
// depth layers inside (CardLayers.astro) slide by their own depth. A glare follows the cursor.
// Mouse and trackpad only: off for touch, pen and reduced motion, so a finger scrolls and taps as usual.
// While the springs move the card carries .is-tilting (no CSS transform transition); a 'tilt-reset'
// event on the card snaps it flat at once, so a flip that follows plays from rest.
import { SPRINGS, spring, animator, tiltFromPoint } from './spring.ts';

const MAX = 12; // lean range in degrees: +-6 at the card edges
const PEAK = MAX / 2;

export function initTilt(root: ParentNode = document) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  for (const tilt of root.querySelectorAll<HTMLElement>('.t-tilt')) {
    const card = tilt.querySelector<HTMLElement>('.t-tilt-card');
    if (!card || tilt.dataset.tiltReady) continue;
    tilt.dataset.tiltReady = '1';
    const rx = spring(0, ...SPRINGS.tilt), ry = spring(0, ...SPRINGS.tilt), glare = spring(0, ...SPRINGS.glare);
    const set = (k: string, v: number, unit = '') => card.style.setProperty(k, v.toFixed(3) + unit);
    const render = () => {
      set('--tilt-rx', rx.x, 'deg');
      set('--tilt-ry', ry.x, 'deg');
      set('--tilt-ox', ry.x / PEAK);
      set('--tilt-oy', -rx.x / PEAK);
      set('--tilt-g', Math.max(0, Math.min(1, glare.x)));
      const moving = rx.x !== rx.t || ry.x !== ry.t || rx.v !== 0 || ry.v !== 0;
      card.classList.toggle('is-tilting', moving || rx.t !== 0 || ry.t !== 0);
    };
    const kick = animator([rx, ry, glare], render);
    const flat = () => { rx.t = ry.t = glare.t = 0; tilt.classList.remove('is-hover'); kick(); };
    tilt.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !fine.matches || reduce.matches) return;
      const t = tiltFromPoint(e.clientX, e.clientY, tilt.getBoundingClientRect(), MAX);
      rx.t = t.rx; ry.t = t.ry; glare.t = 1;
      card.style.setProperty('--tilt-gx', `${t.gx}%`);
      card.style.setProperty('--tilt-gy', `${t.gy}%`);
      tilt.classList.add('is-hover');
      kick();
    });
    tilt.addEventListener('pointerleave', flat);
    card.addEventListener('tilt-reset', () => {
      for (const s of [rx, ry, glare]) { s.t = s.x = 0; s.v = 0; }
      tilt.classList.remove('is-hover');
      render();
    });
    reduce.addEventListener('change', () => card.dispatchEvent(new Event('tilt-reset')));
  }
}
