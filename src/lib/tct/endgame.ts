// End of battle: who sank whom (kill marks, MVP) and the post-game feedback payload. Pure: reads engine events and
// state only, so the end screen shows what really happened and the tests need no DOM.
import type { GameEvent, Side, State } from './engine.ts';

/** kills: killer uid -> card ids it sank. side: killer uid -> side. launcher: salvo id -> uid that launched it. */
export type Tally = { kills: Record<string, string[]>; side: Record<string, Side>; launcher: Record<string, string> };
export const EMPTY_TALLY: Tally = { kills: {}, side: {}, launcher: {} };

/** Folds one action's events into the tally. `before` is every unit on the board before the action (uid -> id, side). */
export function tally(t: Tally, events: GameEvent[], before: Record<string, { id: string; side: Side }>): Tally {
  const kills = { ...t.kills }, side = { ...t.side }, launcher = { ...t.launcher };
  const lastBy: Record<string, string | undefined> = {};
  for (const e of events) {
    if (e.e === 'launched') launcher[e.salvo] = e.uid;
    else if (e.e === 'hit') lastBy[e.target] = e.uid;
    else if (e.e === 'torpHit') lastBy[e.target] = e.salvo ? launcher[e.salvo] : undefined;
    else if (e.e === 'sunk') {
      const by = lastBy[e.uid], victim = before[e.uid];
      if (!by || !victim) continue;
      kills[by] = [...(kills[by] ?? []), victim.id];
      side[by] = before[by]?.side ?? side[by] ?? (victim.side === 'A' ? 'B' : 'A');
    }
  }
  return { kills, side, launcher };
}

export const unitsBefore = (s: State) => Object.fromEntries(s.units.map((u) => [u.uid, { id: u.id, side: u.side }]));

export type Summary = { sunk: number; lost: number; turns: number; mvp: { name: string; kills: number } | null; afloat: string[] };

/** The battle seen from side A. */
export function summary(s: State, t: Tally): Summary {
  let sunk = 0, lost = 0, best: { uid: string; kills: number } | null = null;
  for (const [uid, ids] of Object.entries(t.kills)) {
    if (t.side[uid] === 'A') {
      sunk += ids.length;
      if (!best || ids.length > best.kills) best = { uid, kills: ids.length };
    } else lost += ids.length;
  }
  const mvpId = best && (s.units.find((u) => u.uid === best!.uid)?.id ?? null);
  return {
    sunk, lost, turns: Math.ceil(s.turn / 2),
    mvp: best ? { name: mvpId ? s.defs[mvpId].name : 'A ship now lost', kills: best.kills } : null,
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
