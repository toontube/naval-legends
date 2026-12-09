// Saved free battle in localStorage. Parsed once, here, where outside data comes in: anything that is not a
// complete, unfinished game for the current cards becomes null (start fresh) instead of reaching the UI.
// Bump the key whenever State changes shape so old saves are ignored, not misread.
import { legal, type State } from './engine.ts';
import type { Level } from './bot.ts';
import type { ShipDef } from './units.ts';
import { EMPTY_TALLY, type Tally } from './endgame.ts';
import type { SpecialDef } from './specials.ts';

export const SAVE_KEY = 'tct-play-v5';
const V = 5;
export type Saved = { v: typeof V; mode: 'free'; game: State; step: number; dice: number; level: Level; started: number; log: string[]; tally: Tally };

const isObj = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x);
const strs = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');

export function parseSave(raw: string | null, defs: ShipDef[], specials: SpecialDef[] = []): Saved | null {
  try {
    const s: unknown = JSON.parse(raw ?? 'null');
    // Only free battles are resumed. The tutorial is scripted (dice, steps, Admiral turns) and always starts clean.
    if (!isObj(s) || s.v !== V || s.mode !== 'free') return null;
    if (s.level !== 'cadet' && s.level !== 'admiral') return null;
    if (!strs(s.log) || typeof s.started !== 'number') return null;
    const g = s.game;
    if (!isObj(g) || g.winner || typeof g.turn !== 'number' || (g.active !== 'A' && g.active !== 'B')) return null;
    if (!isObj(g.hand) || !strs(g.hand.A) || !strs(g.hand.B) || !isObj(g.deck) || !strs(g.deck.A) || !strs(g.deck.B) || !Array.isArray(g.units) || !Array.isArray(g.salvos)) return null;
    const current = Object.fromEntries(defs.map((d) => [d.id, d]));
    const sp = Object.fromEntries(specials.map((d) => [d.id, d]));
    const cards = [...g.hand.A, ...g.hand.B, ...g.deck.A, ...g.deck.B];
    if (!cards.every((id) => typeof id === 'string' && (current[id] || sp[id]))) return null;
    if (!g.units.every((u: any) => typeof u?.id === 'string' && current[u.id])) return null;
    // A stat or text change on a card applies to a resumed game too.
    const game = { ...g, defs: current, ...(specials.length ? { specials: sp } : {}) } as State;
    legal(game); // throws on a state the engine cannot read
    return { v: V, mode: 'free', game, step: 0, dice: 0, level: s.level, started: s.started, log: s.log, tally: parseTally(s.tally) };
  } catch { return null; }
}

// The one writer. The version lives here next to the reader, so the page cannot write a version the loader rejects.
export function serializeSave(x: { game: State; level: Level; started: number; log: string[]; tally: Tally }): string {
  return JSON.stringify({ v: V, mode: 'free', step: 0, dice: 0, ...x } satisfies Saved);
}

// Kill marks are cosmetic: a missing or odd tally (older save) resumes the battle with no marks rather than failing.
function parseTally(x: unknown): Tally {
  if (!isObj(x) || !isObj(x.kills) || !isObj(x.by) || !isObj(x.launcher)) return EMPTY_TALLY;
  const kills = Object.values(x.kills).every(strs), by = Object.values(x.by).every((v) => isObj(v) && (v.side === 'A' || v.side === 'B') && typeof v.id === 'string');
  const launcher = Object.values(x.launcher).every((v) => typeof v === 'string');
  return kills && by && launcher ? (x as Tally) : EMPTY_TALLY;
}
