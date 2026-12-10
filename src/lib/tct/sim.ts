// Bot vs bot simulation, used by scripts/tct-sim.ts and a smoke test.
import { apply, newGame, seeded, type Side, type State } from './engine.ts';
import { botAction, type Level } from './bot.ts';
import { STARTER, type ShipDef } from './units.ts';
import type { SpecialDef } from './specials.ts';

export type Decks = Record<Side, string[]>;
const STARTER_DECKS: Decks = { A: STARTER.Allied, B: STARTER.Axis };
export function playOut(defs: ShipDef[], seed: number, first: Side, levels: Record<Side, Level> = { A: 'admiral', B: 'admiral' }, decks: Decks = STARTER_DECKS, specials: SpecialDef[] = []) {
  const rng = seeded(seed);
  let s: State = newGame(defs, decks, { first, rng, specials }); // decks shuffled, as in free play
  for (let i = 0; i < 8000 && !s.winner; i++) s = apply(s, botAction(s, levels[s.active]), rng).state;
  return { winner: s.winner, rounds: s.round, turns: s.turn };
}
export function simulate(defs: ShipDef[], games = 200, decks: Decks = STARTER_DECKS, specials: SpecialDef[] = []) {
  const res = Array.from({ length: games }, (_, i) => ({ first: (i % 2 ? 'B' : 'A') as Side, ...playOut(defs, 1000 + i, i % 2 ? 'B' : 'A', undefined, decks, specials) }));
  const n = (f: (r: (typeof res)[number]) => boolean) => res.filter(f).length;
  const rounds = res.map((r) => r.rounds).sort((a, b) => a - b);
  return {
    games, draws: n((r) => !r.winner),
    alliedWins: n((r) => r.winner?.side === 'A'), axisWins: n((r) => r.winner?.side === 'B'),
    firstPlayerWins: n((r) => r.winner?.side === r.first),
    byHold: n((r) => r.winner?.how === 'hold-long'), byAnnihilation: n((r) => r.winner?.how === 'annihilation'),
    avgRounds: +(rounds.reduce((t, x) => t + x, 0) / games).toFixed(1), medianRounds: rounds[games >> 1], minRounds: rounds[0], maxRounds: rounds[games - 1],
  };
}
