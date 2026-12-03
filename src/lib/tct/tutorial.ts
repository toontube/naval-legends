// Phase 1: the scripted tutorial. Same engine as free play, fixed fleets and fixed dice, so every player sees the
// same story and the tutorial cannot teach a rule the engine does not enforce.
import { newGame, type Action, type State } from './engine.ts';
import { QUICKSTART, type ShipDef } from './units.ts';

// you: the one action the player must take (everything else is dimmed). admiral: actions played on Continue.
export type Step = { line: string; you?: Action; admiral?: Action[] };
const end: Action = { t: 'end' };
// uids are handed out in play order: u1 Fletcher, u2 Yukikaze, u3 Prinz Eugen, u4 Belfast, u5 Bismarck, u6 Iowa.
export const STEPS: Step[] = [
  { line: 'intro' },
  { line: 'resources', you: { t: 'play', id: 'uss-fletcher' } },
  { line: 'no-activate', you: end },
  { line: 'admiral-plays', admiral: [{ t: 'play', id: 'yukikaze' }, end] },
  { line: 'activate', you: { t: 'activate', uid: 'u1' } },
  { line: 'move', you: { t: 'move', uid: 'u1', to: 2 } },
  { line: 'fire', you: { t: 'fire', uid: 'u1', weapon: 'main', target: 'u2' } },
  { line: 'torpedo', you: { t: 'torp', uid: 'u1', mount: 0 } },
  { line: 'end-unspent', you: end },
  { line: 'admiral-shoots', admiral: [{ t: 'play', id: 'prinz-eugen' }, { t: 'activate', uid: 'u2' }, { t: 'fire', uid: 'u2', weapon: 'main', target: 'u1' }, end] },
  { line: 'activate-2', you: { t: 'activate', uid: 'u1' } },
  { line: 'sink', you: { t: 'fire', uid: 'u1', weapon: 'main', target: 'u2' } },
  { line: 'play-belfast', you: { t: 'play', id: 'hms-belfast' } },
  { line: 'hold-threat', you: end },
  { line: 'admiral-bismarck', admiral: [{ t: 'play', id: 'bismarck' }, end] },
  { line: 'play-iowa', you: { t: 'play', id: 'uss-iowa' } },
  { line: 'activate-belfast', you: { t: 'activate', uid: 'u4' } },
  { line: 'pen-arm', you: { t: 'fire', uid: 'u4', weapon: 'main', target: 'u3' } },
  { line: 'end-tutorial' },
];
// Dice faces in the order the story rolls them: Fletcher hits (5); torpedoes: dodged (5), hit (2) for 1 damage (1),
// dodged (6); Yukikaze hits Fletcher (4); Fletcher sinks Yukikaze (6); Belfast hits Prinz Eugen (5).
export const DICE = [5, 5, 2, 1, 6, 4, 6, 5];
export const tutorialStart = (defs: ShipDef[]): State => newGame(defs, { A: QUICKSTART.Allied, B: QUICKSTART.Axis }, {});
// Starts on turn 1 with STARTING_RESOURCES (3): the same 3, 4, 5 ... resources the script was written for when it began on turn 3.
export const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
