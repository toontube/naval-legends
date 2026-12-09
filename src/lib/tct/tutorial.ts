// Onboarding v2: three short learn-by-doing missions on the same engine as free play. Missions 1 and 2 use fixed
// fleets and fixed dice, so every player gets the same guaranteed win and the script cannot teach a rule the engine
// does not enforce. Mission 3 is the full Quickstart battle against the Cadet bot, with hints only when idle.
import { newGame, type Action, type Band, type Side, type State } from './engine.ts';
import { QUICKSTART, type ShipDef } from './units.ts';

// you: the one action the player must take (everything else is locked). admiral: actions played on Continue.
export type Step = { line: string; you?: Action; admiral?: Action[] };
export type MissionId = 1 | 2 | 3;
export type Mission = {
  id: MissionId; title: string; goal: string;
  start: (defs: ShipDef[]) => State;
  steps: Step[]; dice: number[];
  intro?: string; // line shown when a free mission (3) starts
  done: string;   // the celebrate line
  free?: true;    // mission 3: real dice, the bot plays, hints when idle
};

// A ship already at sea when the mission opens (same shape the engine gives a played card, but arrived last turn).
function atSea(s: State, id: string, side: Side, band: Band, hp?: number) {
  s.hand[side].splice(s.hand[side].indexOf(id), 1);
  const d = s.defs[id];
  s.units.push({ uid: `u${s.nextId++}`, id, side, band, hp: hp ?? d.hp, playedTurn: 0, active: false, moved: false,
    fired: [], torpedoed: false, shots: d.mounts.map(() => 0), turnMounts: [] });
}
const end: Action = { t: 'end' };
// Missions open in round 3 (3 resources) so the 3-cost destroyers can act. Free play starts at round 1 per the rules.
const ROUND_3 = 5;
const duel = (defs: ShipDef[]) => newGame(defs, { A: ['uss-fletcher'], B: ['yukikaze'] }, { turn: ROUND_3 });

export const MISSIONS: Mission[] = [
  {
    id: 1, title: 'Deploy and fire', goal: 'Sink the crippled Yukikaze',
    // Yukikaze (u1) waits in the enemy Long with 1 health. Fletcher is in your hand; she becomes u2.
    start: (defs) => { const s = duel(defs); atSea(s, 'yukikaze', 'B', 3, 1); return s; },
    steps: [
      { line: 'm1-intro' },
      { line: 'm1-play', you: { t: 'play', id: 'uss-fletcher' } },
      { line: 'm1-wait', you: end },
      { line: 'm1-admiral', admiral: [end] },
      { line: 'm1-activate', you: { t: 'activate', uid: 'u2' } },
      { line: 'm1-fire', you: { t: 'fire', uid: 'u2', weapon: 'main', target: 'u1' } },
    ],
    dice: [], // Basic guns always hit
    done: 'm1-done',
  },
  {
    id: 2, title: 'Close the range', goal: 'Torpedo Yukikaze',
    // Yukikaze (u1) at full health in the enemy Long; Fletcher (u2) already at sea in your Long.
    start: (defs) => { const s = duel(defs); atSea(s, 'yukikaze', 'B', 3); atSea(s, 'uss-fletcher', 'A', 0); return s; },
    steps: [
      { line: 'm2-activate', you: { t: 'activate', uid: 'u2' } },
      { line: 'm2-move', you: { t: 'move', uid: 'u2', to: 2 } },
      { line: 'm2-torp', you: { t: 'torp', uid: 'u2', mount: 0 } },
    ],
    dice: [2, 3], // the first torpedo is not dodged (needs 4+), damage 3 +1 (Yukikaze has no TDS): she sinks
    done: 'm2-done',
  },
  {
    id: 3, title: 'Win the battle', goal: 'Sink every enemy ship, or hold their Long',
    start: (defs) => newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }, { first: 'A', turn: ROUND_3 }),
    steps: [], dice: [], intro: 'm3-intro', done: 'm3-done', free: true,
  },
];
export const mission = (id: MissionId) => MISSIONS[id - 1];
export const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
/** Seconds without input before mission 3 offers a hint. */
export const IDLE_HINT_MS = 6000;
