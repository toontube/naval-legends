// TIN CANS & TITANS hero fan: foil sheen, cursor parallax, and pausing.
// The deal-in, the float and the hover lift are CSS (src/styles/ttt.css); this script only
// adds what CSS cannot: a sheen on a timer, a fan that leans toward the cursor on a spring, and stopping
// every loop while the hero is off-screen or the tab is hidden. Transform and opacity only.
// Reduced motion: the script does nothing and the CSS shows a static fan.
import { SPRINGS, spring, animator } from './spring.ts';

const SHEEN_MIN = 6000; // ms between ambient sweeps
const SHEEN_MAX = 8000;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/** Next card to shine (round robin) and how long to wait first. rand is in [0, 1). */
export const nextSheen = (prev: number, count: number, rand: number) => ({
  index: (prev + 1) % count,
  delay: Math.round(SHEEN_MIN + rand * (SHEEN_MAX - SHEEN_MIN)),
});

/** Cursor position relative to the fan's centre, -1..1 on each axis. */
export const tiltFromPointer = (x: number, y: number, r: { left: number; top: number; width: number; height: number }) => ({
  px: clamp((x - (r.left + r.width / 2)) / (r.width / 2)) || 0,
  py: clamp((y - (r.top + r.height / 2)) / (r.height / 2)) || 0,
});

export function initHeroFan(fan: HTMLElement | null) {
  if (!fan || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const stage = fan.querySelector<HTMLElement>('.fan-stage')!;
  const cards = [...fan.querySelectorAll<HTMLElement>('.fan-card')];
  const sheens = cards.map((c) => c.querySelector<HTMLElement>('.fan-sheen')!);

  // Restart the one-shot sweep (class off, reflow, class on).
  const shine = (i: number) => {
    const s = sheens[i];
    s.classList.remove('is-on');
    void s.offsetWidth;
    s.classList.add('is-on');
  };
  sheens.forEach((s) => s.addEventListener('animationend', () => s.classList.remove('is-on')));
  // Each card gets one sweep as it lands.
  cards.forEach((c, i) => c.addEventListener('animationend', (e) => { if (e.target === c) shine(i); }));

  // Ambient sweep: one card every 6-8 s, only while the hero is visible.
  let visible = true, last = -1, timer = 0;
  const running = () => visible && !document.hidden;
  const schedule = () => {
    clearTimeout(timer);
    if (!running()) return;
    const n = nextSheen(last, cards.length, Math.random());
    timer = window.setTimeout(() => { last = n.index; shine(last); schedule(); }, n.delay);
  };
  const sync = () => {
    fan.classList.toggle('is-paused', !running());
    schedule();
  };
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(fan);
  document.addEventListener('visibilitychange', sync);
  sync();

  // Parallax: mouse and trackpad only. Touch gets no tilt, so scrolling is never touched.
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const hero = fan.closest<HTMLElement>('.hero') ?? fan;
  // The lean runs on the parallax ticket's tilt spring (220/18); the depth layers read --tilt-ox/--tilt-oy.
  const px = spring(0, ...SPRINGS.tilt), py = spring(0, ...SPRINGS.tilt);
  const kick = animator([px, py], () => {
    stage.style.setProperty('--px', px.x.toFixed(3));
    stage.style.setProperty('--py', py.x.toFixed(3));
    stage.style.setProperty('--tilt-ox', px.x.toFixed(3));
    stage.style.setProperty('--tilt-oy', py.x.toFixed(3));
  });
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !fine.matches) return;
    const t = tiltFromPointer(e.clientX, e.clientY, fan.getBoundingClientRect());
    px.t = t.px; py.t = t.py;
    kick();
  });
  hero.addEventListener('pointerleave', () => { px.t = py.t = 0; kick(); });
}
