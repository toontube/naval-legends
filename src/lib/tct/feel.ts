// Pure helpers for the play screen's "game feel": springs, the hand fan, idle sway, which drops are legal, which
// ships wear foil, and how engine events become animation beats. No DOM here; src/components/tct/feel.ts draws.
import { RULES } from './rules.config.ts';
import { apply, legal, moveTargets, type Action, type Band, type GameEvent, type State } from './engine.ts';

// --- Springs: the visual layer eases toward the logical slot (semi-implicit Euler, slightly under-damped) ---
export type Spring = { x: number; v: number };
const STIFF = 260;
const DAMP = 24;
export function stepSpring(s: Spring, target: number, dt: number) {
  const h = Math.min(dt, 1 / 30); // a long frame gap (tab switch) is clamped, never integrated in one go
  s.v += (STIFF * (target - s.x) - DAMP * s.v) * h;
  s.x += s.v * h;
  if (dt > h) { s.x = target + (s.x - target) * 0.5; s.v *= 0.5; } // and caught up gently
  return s;
}
export const settled = (s: Spring, target: number) => Math.abs(s.x - target) < 0.05 && Math.abs(s.v) < 0.5;
// Degrees of lean for a card travelling at vx px/s: toward the direction of travel, capped.
export const leanFromVelocity = (vx: number, max = 10) => Math.max(-max, Math.min(max, vx * 0.012)) || 0;

// --- Hand fan: same idea as the hero fan, cards on an arc ---
const FAN_STEP = 5; // degrees between neighbours
const FAN_MAX = 8;
export const FAN_DROP = 18; // px; play.css lifts the hand row by this much (it overlaps the board's foot)
export function handCurve(i: number, n: number): { rot: number; y: number } {
  if (n <= 1) return { rot: 0, y: 0 };
  const t = i - (n - 1) / 2; // -k..k
  const rot = Math.max(-FAN_MAX, Math.min(FAN_MAX, t * FAN_STEP));
  // outer cards sit lower on the arc, at most FAN_DROP so the stat row at a card's foot never leaves the screen
  return { rot: rot || 0, y: Math.min(FAN_DROP, Math.round(t * t * 3 * 10) / 10) };
}

// --- Idle sway: ships at sea, out of phase. The sway itself is a CSS animation; each ship starts at its own point
// of the loop (a negative delay derived from its id), so neighbours never bob in step.
export const SWAY_SECONDS = 7;
export function swayDelay(key: string) {
  let h = 2166136261; // FNV-1a, so u1 and u2 land far apart
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; // final mix
  return -Math.round(((h >>> 0) / 4294967296) * SWAY_SECONDS * 100) / 100;
}

// --- Drag to act: a drop is legal only when legal() says so (optionally narrowed by the tutorial filter) ---
export type Drag = { kind: 'card'; id: string } | { kind: 'ship'; uid: string };
const noDice = () => { throw new Error('no dice'); };
const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
export function dropPlan(s: State, drag: Drag, band: Band, allow: (a: Action) => boolean = () => true): Action[] | null {
  const ok = (st: State, a: Action) => allow(a) && legal(st).some((x) => same(x, a));
  if (drag.kind === 'card') {
    const play: Action = { t: 'play', id: drag.id };
    return band === (s.active === 'A' ? 0 : 3) && ok(s, play) ? [play] : null;
  }
  const u = s.units.find((x) => x.uid === drag.uid);
  if (!u || u.side !== s.active) return null;
  const move: Action = { t: 'move', uid: u.uid, to: band };
  if (ok(s, move)) return [move];
  const act: Action = { t: 'activate', uid: u.uid };
  if (!ok(s, act) || !moveTargets(s, u).includes(band)) return null;
  const after = apply(s, act, noDice).state;
  return ok(after, move) ? [act, move] : null;
}
export const dropBands = (s: State, drag: Drag, allow?: (a: Action) => boolean) =>
  ([0, 1, 2, 3] as Band[]).filter((b) => dropPlan(s, drag, b, allow));

// --- Foil: each side's highest cost ship on the board ---
export function flagships(s: State): Set<string> {
  const out = new Set<string>();
  for (const side of ['A', 'B'] as const) {
    const top = s.units.filter((u) => u.side === side).sort((a, b) => s.defs[b.id].cost - s.defs[a.id].cost)[0];
    if (top) out.add(top.uid);
  }
  return out;
}
export const BIG_HIT = 3;

// --- Combat beats, straight from engine events ---
export type Beat =
  | { kind: 'shot'; from: string; to: string; hit: boolean; dmg: number; roll: number | null; need: number }
  | { kind: 'torp'; to: string; hit: boolean; dmg: number; roll: number | null; need: number | null }
  | { kind: 'sink'; uid: string };
export function fxBeats(events: GameEvent[]): Beat[] {
  const out: Beat[] = [];
  for (const e of events) {
    if (e.e === 'hit') out.push({ kind: 'shot', from: e.uid, to: e.target, hit: true, dmg: e.dmg, roll: null, need: 0 }); // Basic guns always hit: no die
    else if (e.e === 'miss') out.push({ kind: 'shot', from: e.uid, to: e.target, hit: false, dmg: 0, roll: e.roll, need: e.need });
    else if (e.e === 'evaded') out.push({ kind: 'torp', to: e.target, hit: false, dmg: 0, roll: e.roll, need: e.need });
    else if (e.e === 'torpHit') out.push({ kind: 'torp', to: e.target, hit: true, dmg: e.dmg, roll: e.roll ?? null, need: e.need ?? null });
    else if (e.e === 'sunk') out.push({ kind: 'sink', uid: e.uid });
  }
  return out;
}
export const MAX_SHAKE = 6; // px
export const shakeAmp = (dmg: number, sunk: boolean) => (sunk ? MAX_SHAKE : dmg >= BIG_HIT ? Math.min(MAX_SHAKE - 2, 1 + dmg * 0.6) : 0);

// The faces a die shows while it tumbles: `n` faces, never the same twice in a row, ending on the roll.
export function dieTumble(face: number, n: number, rand: () => number): number[] {
  const seq = [face];
  while (seq.length < n) {
    const next = seq[0];
    let f = 1 + Math.floor(rand() * 5);
    if (f >= next) f += 1; // any face but the one after it
    seq.unshift(f);
  }
  return seq;
}
