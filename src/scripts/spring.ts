// Springs for card and link motion. Values are "stiffness damping" pairs, the same as the
// designbookmark.com Motion Studies tokens: roll links 380 24, parallax ticket tilt 220 18, glare 300 26.
// One rAF loop runs only while some spring is still moving, then stops.
export const SPRINGS = { roll: [380, 24], tilt: [220, 18], glare: [300, 26] } as { roll: [number, number]; tilt: [number, number]; glare: [number, number] };

export type Spring = { x: number; v: number; t: number; k: number; c: number };
export const spring = (x: number, k: number, c: number): Spring => ({ x, v: 0, t: x, k, c });
export const step = (s: Spring, dt: number) => {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
};
const resting = (s: Spring) => Math.abs(s.x - s.t) < 1e-3 && Math.abs(s.v) < 1e-3;

/** A spring from 0 to 1 as a CSS linear() easing plus the time it takes to settle. */
export function springLinear(k: number, c: number, points = 40) {
  const s = spring(0, k, c);
  s.t = 1;
  const dt = 1 / 600, xs: number[] = [0];
  let t = 0;
  while (!(t > 0.1 && Math.abs(s.x - 1) < 0.002 && Math.abs(s.v) < 0.02) && t < 3) { step(s, dt); t += dt; xs.push(s.x); }
  const ms = Math.round(t * 1000);
  const out = Array.from({ length: points + 1 }, (_, i) => i === points ? 1 : +xs[Math.round((i / points) * (xs.length - 1))].toFixed(3));
  return { easing: `linear(${out.join(',')})`, ms };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Lean toward the pointer: rx/ry in degrees (peak = max at the edges), glare position in %. */
export function tiltFromPoint(x: number, y: number, r: { left: number; top: number; width: number; height: number }, max: number) {
  const px = clamp01((x - r.left) / r.width), py = clamp01((y - r.top) / r.height);
  const round = (v: number) => Math.round(v * 100) / 100 + 0;
  return { rx: round((0.5 - py) * max), ry: round((px - 0.5) * max), gx: round(px * 100), gy: round(py * 100) };
}

/** How far a layer slides for the current tilt. peak is the largest rx/ry, depth the px at full lean. */
export function layerShift(rx: number, ry: number, peak: number, depth: number, layer: number) {
  const r = (v: number) => Math.round(v * 100) / 100 + 0;
  return { x: r((ry / peak) * depth * layer), y: r((-rx / peak) * depth * layer) };
}

// Shared loop: components register a tick that steps their springs and returns true while still moving.
type Tick = (dt: number) => boolean;
const ticks = new Set<Tick>();
let raf = 0, last = 0;
function loop(now: number) {
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  for (const tick of ticks) if (!tick(dt)) ticks.delete(tick);
  raf = ticks.size ? requestAnimationFrame(loop) : 0;
}
/** Returns kick(): call it after changing a target; the springs then run until they rest.
 *  Four sub-steps per frame keep stiff springs stable at 30 fps. Calling kick() twice is harmless. */
export function animator(springs: Spring[], render: () => void) {
  const tick: Tick = (dt) => {
    for (let i = 0; i < 4; i++) springs.forEach((s) => step(s, dt / 4));
    const moving = springs.some((s) => !resting(s));
    if (!moving) springs.forEach((s) => { s.x = s.t; s.v = 0; });
    render();
    return moving;
  };
  return () => {
    ticks.add(tick);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  };
}
