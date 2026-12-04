// End of battle: who sank whom (kill marks, MVP) and the post-game feedback payload. Pure: reads engine events and
// state only, so the end screen shows what really happened and the tests need no DOM.
import type { GameEvent, Side, State } from './engine.ts';

/** kills: killer uid -> card ids it sank. by: killer uid -> its side and card (kept after it sinks). launcher: salvo id -> uid. */
export type Tally = { kills: Record<string, string[]>; by: Record<string, { side: Side; id: string }>; launcher: Record<string, string> };
export const EMPTY_TALLY: Tally = { kills: {}, by: {}, launcher: {} };

/** Folds one action's events into the tally. `before` is every unit on the board before the action (uid -> id, side). */
export function tally(t: Tally, events: GameEvent[], before: Record<string, { id: string; side: Side }>): Tally {
  const kills = { ...t.kills }, by = { ...t.by }, launcher = { ...t.launcher };
  const lastBy: Record<string, string | undefined> = {};
  for (const e of events) {
    // Remember who launched: the salvo can still sink something after its ship is gone.
    if (e.e === 'launched') { launcher[e.salvo] = e.uid; if (before[e.uid]) by[e.uid] = before[e.uid]; }
    else if (e.e === 'hit') lastBy[e.target] = e.uid;
    else if (e.e === 'torpHit') lastBy[e.target] = e.salvo ? launcher[e.salvo] : undefined;
    else if (e.e === 'sunk') {
      const killer = lastBy[e.uid], victim = before[e.uid];
      const who = killer ? before[killer] ?? by[killer] : undefined;
      if (!killer || !victim || !who) continue;
      kills[killer] = [...(kills[killer] ?? []), victim.id];
      by[killer] = who;
    }
  }
  return { kills, by, launcher };
}

export const unitsBefore = (s: State) => Object.fromEntries(s.units.map((u) => [u.uid, { id: u.id, side: u.side }]));

export type Summary = { sunk: number; lost: number; turns: number; mvp: { name: string; kills: number } | null; afloat: string[] };

/** The battle seen from side A. */
export function summary(s: State, t: Tally): Summary {
  let sunk = 0, lost = 0, best: { uid: string; kills: number } | null = null;
  for (const [uid, ids] of Object.entries(t.kills)) {
    if (t.by[uid]?.side === 'A') {
      sunk += ids.length;
      if (!best || ids.length > best.kills) best = { uid, kills: ids.length };
    } else lost += ids.length;
  }
  const mvp = best ? s.defs[t.by[best.uid].id] : undefined;
  return {
    sunk, lost, turns: Math.ceil(s.turn / 2),
    mvp: best && mvp ? { name: mvp.name, kills: best.kills } : null,
    afloat: s.units.filter((u) => u.side === 'A').map((u) => u.uid),
  };
}

export type Confusing = 'rules' | 'buttons' | 'next' | 'nothing';
export type Buy = 'yes' | 'maybe' | 'no';
export type Feedback = { fun: number; confusing: Confusing[]; buy: Buy | null; text: string };
export const NO_FEEDBACK: Feedback = { fun: 0, confusing: [], buy: null, text: '' };
export const TEXT_MAX = 280;

export const canSendFeedback = (f: Feedback) => f.fun > 0 || f.confusing.length > 0 || !!f.buy || f.text.trim().length > 0;

/** The details object posted with source tct-feedback. No email field, ever. */
export function feedbackDetails(f: Feedback, ctx: { side: string; won: boolean; turns: number; tutorial: boolean }) {
  const d: Record<string, string | number | boolean> = {};
  if (f.fun >= 1 && f.fun <= 5) d.fun = f.fun;
  if (f.confusing.length) d.confusing = f.confusing.join(',');
  if (f.buy) d.buy = f.buy;
  const text = f.text.trim().slice(0, TEXT_MAX);
  if (text) d.text = text;
  Object.assign(d, { side: ctx.side, result: ctx.won ? 'win' : 'loss', turns: ctx.turns, tutorial: ctx.tutorial });
  return d;
}

/** The end panel's two optional steps. Skipping feedback still offers the wishlist (Max, 2026-12-04). */
export type EndStep = 'feedback' | 'wishlist' | 'done';
export const nextEndStep = (step: EndStep, _ev: 'sent' | 'skip' | 'done'): EndStep => (step === 'feedback' ? 'wishlist' : 'done');
