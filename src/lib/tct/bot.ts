// The Admiral: a rules-based bot. Plain if/then rules, top to bottom, no search, no LLM.
// botAction(state, level) returns the next action for the active side. Deterministic for a given state.
import { def, isShip, specialOf, enemyLong, legal, moveTargets, damage, ownLong, type Action, type State, type Unit, type Weapon } from './engine.ts';

export type Level = 'cadet' | 'admiral';
const ORDER = { BB: 0, CA: 1, DD: 2 } as const;

function bestTarget(s: State, u: Unit, w: Weapon, cands: Unit[], level: Level, salt: number): Unit {
  if (level === 'cadet') return cands[salt % cands.length];
  const me = u.side;
  const score = (t: Unit) => {
    const { dmg } = damage(def(s, u)[w]!, def(s, t), def(s, u), w);
    const sinks = dmg >= t.hp ? 1000 : 0;
    const threat = t.band === ownLong(me) ? 500 : 0; // rule 2: stop a hold of our Long first
    return sinks + threat + dmg * 10 + def(s, t).cost;
  };
  return [...cands].sort((a, b) => score(b) - score(a))[0];
}

export function botAction(s: State, level: Level = 'admiral'): Action {
  const acts = legal(s);
  const me = s.active;
  const mine = s.units.filter((u) => u.side === me);
  const enemies = s.units.filter((u) => u.side !== me);
  const cur = s.activeUid ? s.units.find((u) => u.uid === s.activeUid) : undefined;

  // Inside an activation: move, then fire everything that reaches, then torpedoes.
  if (cur && !cur.fired.length && !cur.torpedoed && !cur.moved) {
    const d = def(s, cur);
    const opts = moveTargets(s, cur);
    const toward = (b: number) => (enemyLong(me) - b) * (me === 'A' ? 1 : -1); // bands still to go
    // Rule 1: go for the hold. Step into the enemy Long when already counting a hold, or when the enemy has nothing afloat.
    // (Moving in never wins on the spot: the hold is counted at the end of each own turn.)
    const goLong = opts.includes(enemyLong(me)) && (s.hold[me] >= 1 || enemies.length === 0);
    let to: number | undefined = goLong ? enemyLong(me) : undefined;
    // Rule 5: destroyers and short-range ships advance; big guns stay home. With no enemy afloat, everyone advances.
    const advance = d.kind === 'DD' || d.main?.short || enemies.length === 0;
    if (to === undefined && advance && opts.length) {
      const fwd = opts.filter((b) => toward(b) < toward(cur.band)).sort((a, b) => toward(a) - toward(b));
      // destroyers stop once they are next to an enemy (secondary and torpedo range)
      const adjacent = enemies.some((e) => Math.abs(e.band - cur.band) === 1);
      if (fwd.length && !(d.kind === 'DD' && adjacent && enemies.length)) to = fwd[0];
    }
    if (to !== undefined) return { t: 'move', uid: cur.uid, to: to as 0 | 1 | 2 | 3 };
  }
  if (cur) {
    for (const w of ['main', 'sec'] as Weapon[]) {
      const shots = acts.filter((a): a is Extract<Action, { t: 'fire' }> => a.t === 'fire' && a.uid === cur.uid && a.weapon === w);
      if (shots.length) {
        const t = bestTarget(s, cur, w, shots.map((a) => s.units.find((u) => u.uid === a.target)!), level, s.turn);
        return { t: 'fire', uid: cur.uid, weapon: w, target: t.uid };
      }
    }
    // Rule 7: launch when the band the torpedoes enter holds an enemy ship.
    const next = cur.band + (me === 'A' ? 1 : -1);
    const torp = acts.find((a) => a.t === 'torp' && a.uid === cur.uid);
    if (torp && enemies.some((e) => e.band === next)) return torp;
  }
  // Rule 3: play the most expensive ship it can afford while keeping 1 resource per ship that can still activate.
  const ready = mine.filter((u) => !u.active && u.playedTurn !== s.turn);
  // Rule 2b: a resource card first, so the ship choice below sees the extra resources.
  const plays = acts.filter((a): a is Extract<Action, { t: 'play' }> => a.t === 'play');
  const boost = plays.find((p) => specialOf(s, p.id)?.effect?.t === 'resources');
  if (boost) return boost;
  const ships = plays.filter((p) => isShip(s, p.id)).sort((a, b) => s.defs[b.id].cost - s.defs[a.id].cost);
  const play = ships.find((p) => s.defs[p.id].cost <= s.resources - ready.length) ?? (ready.length ? undefined : ships[0]);
  if (play) return play;
  // Rule 4: activate battleships, then cruisers, then destroyers. Ships in our Long that face a threat go first.
  const activ = acts.filter((a): a is Extract<Action, { t: 'activate' }> => a.t === 'activate')
    .map((a) => s.units.find((u) => u.uid === a.uid)!)
    .sort((a, b) => ORDER[def(s, a).kind] - ORDER[def(s, b).kind]);
  if (activ.length) return { t: 'activate', uid: activ[0].uid };
  if (ships.length) return ships[0];
  return { t: 'end' };
}
