// "What is on a card": pins A-E on the USS Iowa card and the matching list.
// Pins pop in, one after another, the first time the card scrolls into view.
// Hover or focus a pin, or hover or tap its list line, and that zone of the card is spotlit
// (the rest dims, a brass glow rings the zone), the line highlights and the pin pulses.
// On a phone a tap on the card cycles A to E, then clears. Zones come from src/lib/card-zones.ts
// in % of the card, so they line up at any width. Reduced motion: no pop, no pulse, instant spotlight (CSS).
import { ZONES, type Zone } from '../lib/card-zones.ts';

/** Index after cur when cycling through n zones; -1 means none. */
export const nextZone = (cur: number, n: number) => (cur + 1 >= n ? -1 : cur + 1);

export function initAnatomy(root: HTMLElement | null) {
  if (!root) return;
  const art = root.querySelector<HTMLElement>('.anat-art')!;
  const pins = [...root.querySelectorAll<HTMLButtonElement>('.anat-pin')];
  const lines = [...root.querySelectorAll<HTMLElement>('.anat-keys li')];
  let cur = -1;
  const show = (i: number) => {
    cur = i;
    root.classList.toggle('is-spot', i >= 0);
    pins.forEach((p, k) => p.setAttribute('aria-pressed', String(k === i)));
    lines.forEach((l, k) => l.classList.toggle('is-on', k === i));
    if (i < 0) return;
    const z = ZONES[pins[i].dataset.zone as Zone];
    for (const [k, v] of [['--zx', z.x], ['--zy', z.y], ['--zw', z.w], ['--zh', z.h]] as const) art.style.setProperty(k, `${v}%`);
  };
  pins.forEach((p, i) => {
    p.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(i); });
    p.addEventListener('focus', () => show(i));
    p.addEventListener('click', (e) => { e.stopPropagation(); show(i); });
  });
  lines.forEach((l, i) => {
    l.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(i); });
    l.addEventListener('click', () => show(i));
  });
  art.addEventListener('click', () => show(nextZone(cur, pins.length)));
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !root.contains(document.activeElement)) show(-1); });
  // Keyboard leaving clears it. A tap on the card also blurs a focused pin (Chrome), but that tap is a cycle, not a leave.
  // On touch the blur lands after pointerup (with the compatibility mousedown), so allow a short window.
  let pressedAt = -1e9;
  root.addEventListener('pointerdown', () => { pressedAt = performance.now(); });
  root.addEventListener('focusout', (e) => { if (performance.now() - pressedAt > 800 && !root.contains(e.relatedTarget as Node)) show(-1); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(-1); });

  // Pop-in: the hidden start state only exists under .js-anat, so pins show if this never runs.
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('js-anat');
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    root.classList.add('is-in');
    io.disconnect();
  }, { threshold: 0.4 });
  io.observe(art);
}
