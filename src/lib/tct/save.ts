// Saved free battle in localStorage. Parsed once, here, where outside data comes in: anything that is not a
// complete, unfinished game for the current cards becomes null (start fresh) instead of reaching the UI.
// Bump the key whenever State changes shape so old saves are ignored, not misread.
import { legal, type State } from './engine.ts';
import type { Level } from './bot.ts';
import type { ShipDef } from './units.ts';

export const SAVE_KEY = 'tct-play-v3';
export type Saved = { v: 3; mode: 'free'; game: State; step: number; dice: number; level: Level; started: number; log: string[] };

const isObj = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x);
const strs = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');

export function parseSave(raw: string | null, defs: ShipDef[]): Saved | null {
  try {
    const s: unknown = JSON.parse(raw ?? 'null');
    // Only free battles are resumed. The tutorial is scripted (dice, steps, Admiral turns) and always starts clean.
    if (!isObj(s) || s.v !== 3 || s.mode !== 'free') return null;
    if (s.level !== 'cadet' && s.level !== 'admiral') return null;
    if (!strs(s.log) || typeof s.started !== 'number') return null;
    const g = s.game;
    if (!isObj(g) || g.winner || typeof g.turn !== 'number' || (g.active !== 'A' && g.active !== 'B')) return null;
    if (!isObj(g.hand) || !strs(g.hand.A) || !strs(g.hand.B) || !Array.isArray(g.units) || !Array.isArray(g.salvos)) return null;
    const current = Object.fromEntries(defs.map((d) => [d.id, d]));
    const ids = [...g.hand.A, ...g.hand.B, ...g.units.map((u: any) => u?.id)];
    if (!ids.every((id) => typeof id === 'string' && current[id])) return null;
    const game = { ...g, defs: current } as State; // a stat change on a card applies to a resumed game too
    legal(game); // throws on a state the engine cannot read
    return { v: 3, mode: 'free', game, step: 0, dice: 0, level: s.level, started: s.started, log: s.log };
  } catch { return null; }
}
