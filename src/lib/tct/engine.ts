// TIN CANS & TITANS Basic rules engine. Pure: no DOM, no Math.random. Dice come from the injected rng.
// One reducer, apply(state, action, rng) -> { state, events }. Illegal actions throw; use legal() to ask first.
import { RULES } from './rules.config.ts';
import { penVsArm, calibreDamage } from './tables.ts';
import { has, type Ability, type Battery, type Faction, type ShipDef } from './units.ts';
import type { SpecialDef } from './specials.ts';
import { DECKS, type DeckId } from './factions.ts';

export type Side = 'A' | 'B';
export type Band = 0 | 1 | 2 | 3; // 0 = A Long, 1 = A Short, 2 = B Short, 3 = B Long
export type Weapon = 'main' | 'sec';
export type Unit = { uid: string; id: string; side: Side; band: Band; hp: number; playedTurn: number;
  active: boolean; moved: boolean; fired: Weapon[]; torpedoed: boolean;
  shots: number[]; turnMounts: number[]; spent?: Ability['kind'][] }; // shots per launcher this game, launchers fired this turn, once-per-game abilities used
export type Salvo = { id: string; side: Side; band: number; count: number; travelLeft: number; speed?: number }; // speed: bands per turn (Kitakami 2)
export type State = {
  defs: Record<string, ShipDef>; fac: Record<Side, Faction>;
  specials?: Record<string, SpecialDef>; // non-ship cards in the decks (specials.ts); absent in tutorials and older saves
  turn: number; round: number; first: Side; active: Side; resources: number;
  deck: Record<Side, string[]>; hand: Record<Side, string[]>; units: Unit[]; salvos: Salvo[];
  hold: Record<Side, number>; nextId: number; activeUid?: string;
  lostOn?: Record<Side, number>; // game turn each side last lost a ship (Yudachi)
  winner?: { side: Side; how: 'annihilation' | 'hold-long' };
};
export type Action =
  | { t: 'play'; id: string } | { t: 'activate'; uid: string } | { t: 'move'; uid: string; to: Band }
  | { t: 'fire'; uid: string; weapon: Weapon; target: string } | { t: 'torp'; uid: string; mount: number } | { t: 'end' };
export type GameEvent =
  | { e: 'turn'; side: Side; round: number; resources: number } | { e: 'drew'; side: Side; id: string } | { e: 'played'; side: Side; uid: string; id: string }
  | { e: 'special'; side: Side; id: string } | { e: 'activated'; uid: string } | { e: 'moved'; uid: string; from: Band; to: Band }
  | { e: 'hit'; uid: string; target: string; weapon: Weapon; dmg: number; base: number; mod: number }
  | { e: 'miss'; uid: string; target: string; weapon: Weapon; roll: number; need: number } | { e: 'sunk'; uid: string } | { e: 'launched'; uid: string; count: number; salvo: string }
  | { e: 'evaded'; target: string; roll: number; need: number } | { e: 'torpHit'; target: string; dmg: number; roll?: number; need?: number; salvo?: string }
  | { e: 'holding'; side: Side; count: number } | { e: 'win'; side: Side; how: 'annihilation' | 'hold-long' };
export type Rng = () => number;

export const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');
export const dir = (s: Side) => (s === 'A' ? 1 : -1);
export const ownLong = (s: Side): Band => (s === 'A' ? 0 : 3);
export const enemyLong = (s: Side): Band => (s === 'A' ? 3 : 0);
export const d6 = (rng: Rng) => 1 + Math.floor(rng() * 6);
export const def = (s: State, u: Unit) => s.defs[u.id];
// Drach 2026-12-04 (Q16): resources per ROUND, both players get the same value: 1, 2, 3, ... capped at 12.
export const resourcesFor = (_turn: number, round: number) => Math.min(RULES.MAX_RESOURCES, round);
// Fisher-Yates with the injected rng (no Math.random in the engine).
export function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Top card of the deck goes to the hand. An empty deck draws nothing.
function draw(s: State, side: Side, ev?: GameEvent[]) {
  const id = s.deck[side].shift();
  if (id === undefined) return;
  s.hand[side].push(id);
  ev?.push({ e: 'drew', side, id });
}

// `fleets` are the two decks. With opts.rng each deck is shuffled; without it the listed order is the draw order
// (tutorials and tests). Each player then draws OPENING_HAND cards (Drach Q18).
export function newGame(defs: ShipDef[], fleets: Record<Side, string[]>, opts: { first?: Side; turn?: number; rng?: Rng; specials?: SpecialDef[] } = {}): State {
  const map = Object.fromEntries(defs.map((d) => [d.id, d]));
  const sp = Object.fromEntries((opts.specials ?? []).map((d) => [d.id, d]));
  for (const id of [...fleets.A, ...fleets.B]) if (!map[id] && !sp[id]) throw new Error(`unknown card ${id}`);
  // A deck's side: its first ship's, else (a deck of specials only, tests) its specials' nation.
  const facOf = (xs: string[]): Faction => map[xs.find((id) => map[id]) ?? '']?.fac ??
    DECKS[(xs.map((id) => sp[id]?.deck).find((d) => d && d !== 'any') ?? 'us') as DeckId].side;
  const first = opts.first ?? 'A';
  const turn = opts.turn ?? 1; // tests may start later; first player always opens
  const round = Math.ceil(turn / 2);
  const deck = (xs: string[]) => (opts.rng ? shuffle(xs, opts.rng) : [...xs]);
  const s: State = { defs: map, ...(opts.specials ? { specials: sp } : {}), fac: { A: facOf(fleets.A), B: facOf(fleets.B) }, turn, round, first, active: first,
    resources: resourcesFor(turn, round), deck: { A: deck(fleets.A), B: deck(fleets.B) }, hand: { A: [], B: [] },
    units: [], salvos: [], hold: { A: 0, B: 0 }, nextId: 1 };
  for (const side of ['A', 'B'] as Side[]) for (let i = 0; i < RULES.OPENING_HAND; i++) draw(s, side);
  return s;
}

// Damage of one battery on one target: calibre-to-damage table + PEN vs ARM, at least MIN_DAMAGE. Guns always hit (Basic).
// Washington's main battery adds its bonus to every hit.
export function damage(b: Battery, target: ShipDef, shooter?: ShipDef, weapon: Weapon = 'main') {
  const base = calibreDamage(b.calibre);
  const mod = penVsArm(b.pen, target.arm);
  const bonus = (weapon === 'main' && shooter && has(shooter, 'main-bonus')?.dmg) || 0;
  return { base, mod, dmg: Math.max(RULES.MIN_DAMAGE, base + mod) + bonus };
}
// Can this battery reach that band? b.reach comes from the card (printed) or the sheet's range letter (RANGE_REACH).
export function reaches(b: Battery | null, _weapon: Weapon, from: number, to: number, bonus = 0) {
  return !!b && Math.abs(from - to) <= b.reach + bonus;
}
// Texas "Flood the tanks": +1 main range while she has not moved this turn.
const reachBonus = (s: State, u: Unit, w: Weapon) => (w === 'main' && !u.moved && has(def(s, u), 'flood-tanks') ? 1 : 0);
const enemyIn = (s: State, side: Side, band: number) => s.units.some((u) => u.side !== side && u.band === band);
// Bands a unit may move to now (path may not enter or cross an enemy band).
export function moveTargets(s: State, u: Unit): Band[] {
  const out: Band[] = [];
  const max = RULES.MOVE_BANDS(def(s, u).spd);
  for (const step of [1, -1]) {
    for (let k = 1; k <= max; k++) {
      const b = u.band + step * k;
      if (b < 0 || b > 3 || enemyIn(s, u.side, b)) break;
      out.push(b as Band);
    }
  }
  return out;
}
export const canActivate = (s: State, u: Unit) =>
  u.side === s.active && !u.active && u.playedTurn !== s.turn && s.resources >= 1 && !s.winner;
// A card in a hand is a ship (s.defs) or a special card (s.specials). Specials are not ships: no board, no Long rule.
export const specialOf = (s: State, id: string) => s.specials?.[id];
export const costOf = (s: State, id: string) => specialOf(s, id)?.cost ?? s.defs[id].cost;
export const isShip = (s: State, id: string) => !!s.defs[id];
export const canPlay = (s: State, id: string) => specialOf(s, id)
  ? !s.winner && s.hand[s.active].includes(id) && specialOf(s, id)!.cost <= s.resources
  : !s.winner && !!s.defs[id] && s.hand[s.active].includes(id) && s.defs[id].cost <= s.resources &&
  (RULES.DEPLOY_INTO_OCCUPIED_LONG || !enemyIn(s, s.active, ownLong(s.active)));
const hasFired = (u: Unit) => u.fired.length > 0 || u.torpedoed;
export const canMove = (s: State, u: Unit) => s.activeUid === u.uid && !u.moved && !hasFired(u);
export const canFire = (s: State, u: Unit, w: Weapon, t: Unit) => {
  const b = def(s, u)[w];
  return s.activeUid === u.uid && !!b && !u.fired.includes(w) && t.side !== u.side && reaches(b, w, u.band, t.band, reachBonus(s, u, w)) &&
    (RULES.ALL_WEAPONS_PER_ACTIVATION || !hasFired(u));
};
// Printed Basic: torpedoes are single use; P and S: only one of the two per turn; C (centreline): any time.
// A launcher with a reload (IJN "Can Reload Torps") fires RULES.RELOADS more times, never twice in one turn.
export const canTorp = (s: State, u: Unit, mount: number) => {
  const ms = def(s, u).mounts, m = ms[mount];
  if (s.activeUid !== u.uid || !Number.isInteger(mount) || !m) return false;
  const sideUsed = u.turnMounts.some((i) => ms[i].side !== 'C');
  return !u.turnMounts.includes(mount) && u.shots[mount] < 1 + (m.reload ? RULES.RELOADS : 0) &&
    (m.side === 'C' || !sideUsed) && (RULES.ALL_WEAPONS_PER_ACTIVATION || !hasFired(u));
};

// Every legal action right now. The UI and the bot both use this; the reducer enforces the same checks.
export function legal(s: State): Action[] {
  if (s.winner) return [];
  const acts: Action[] = [];
  for (const id of new Set(s.hand[s.active])) if (canPlay(s, id)) acts.push({ t: 'play', id });
  for (const u of s.units.filter((x) => x.side === s.active)) {
    if (canActivate(s, u)) acts.push({ t: 'activate', uid: u.uid });
    if (canMove(s, u)) for (const to of moveTargets(s, u)) acts.push({ t: 'move', uid: u.uid, to });
    for (const w of ['main', 'sec'] as Weapon[]) for (const t of s.units) if (canFire(s, u, w, t)) acts.push({ t: 'fire', uid: u.uid, weapon: w, target: t.uid });
    def(s, u).mounts.forEach((_, m) => canTorp(s, u, m) && acts.push({ t: 'torp', uid: u.uid, mount: m }));
  }
  acts.push({ t: 'end' });
  return acts;
}

const clone = (s: State): State => structuredClone(s);
const unit = (s: State, uid: string) => {
  const u = s.units.find((x) => x.uid === uid);
  if (!u) throw new Error(`no unit ${uid}`);
  return u;
};
const spend = (u: Unit, k: Ability['kind']) => { u.spent = [...(u.spent ?? []), k]; };
const spent = (u: Unit, k: Ability['kind']) => !!u.spent?.includes(k);
function hurt(s: State, target: Unit, dmg: number, ev: GameEvent[]) {
  target.hp -= dmg;
  const d = def(s, target), lost = s.lostOn?.[target.side];
  // Yudachi: a friendly ship sank in the last RULES.LUCK_VAMPIRE_TURNS game turns -> she cannot drop below 1.
  if (target.hp <= 0 && has(d, 'luck-vampire') && lost !== undefined && s.turn - lost >= 1 && s.turn - lost <= RULES.LUCK_VAMPIRE_TURNS) target.hp = 1;
  // Takao: the first time she would sink she stays afloat on 1 health.
  if (target.hp <= 0 && has(d, 'born-survivor') && !spent(target, 'born-survivor')) { target.hp = 1; spend(target, 'born-survivor'); }
  if (target.hp <= 0) {
    s.lostOn = { A: -99, B: -99, ...s.lostOn, [target.side]: s.turn };
    s.units = s.units.filter((x) => x !== target);
    ev.push({ e: 'sunk', uid: target.uid });
    checkAnnihilation(s, ev);
  }
}
function checkAnnihilation(s: State, ev: GameEvent[]) {
  for (const side of ['A', 'B'] as Side[]) {
    // Drach Q15: lose when you have no ships in play and none in hand after your final draw (deck empty).
    if (!s.winner && !s.hand[side].some((id) => isShip(s, id)) && !s.deck[side].some((id) => isShip(s, id)) && !s.units.some((u) => u.side === side)) {
      s.winner = { side: other(side), how: 'annihilation' };
      ev.push({ e: 'win', side: other(side), how: 'annihilation' });
    }
  }
}
// A salvo moves one band; if it enters a band with enemy ships, each torpedo attacks the most valuable one there.
function advanceSalvo(s: State, sv: Salvo, rng: Rng, ev: GameEvent[]) {
  sv.travelLeft -= 1;
  for (let k = 0; k < (sv.speed ?? 1) && sv.count > 0 && sv.band >= 0 && sv.band <= 3; k++) stepSalvo(s, sv, rng, ev);
  if (sv.travelLeft <= 0 || sv.count <= 0 || sv.band < 0 || sv.band > 3) s.salvos = s.salvos.filter((x) => x !== sv);
}
function stepSalvo(s: State, sv: Salvo, rng: Rng, ev: GameEvent[]) {
  sv.band += dir(sv.side);
  let left = sv.count;
  while (left > 0 && sv.band >= 0 && sv.band <= 3 && !s.winner) {
    const targets = s.units.filter((u) => u.side !== sv.side && u.band === sv.band).sort((a, b) => def(s, b).cost - def(s, a).cost);
    if (!targets.length) break;
    const t = targets[0];
    const need = RULES.EVADE(def(s, t).spd);
    const roll = d6(rng);
    left -= 1;
    if (roll >= need) { ev.push({ e: 'evaded', target: t.uid, roll, need }); continue; }
    // Kidd: once per game a torpedo that would hit her misses.
    if (has(def(s, t), 'torpedo-dodge') && !spent(t, 'torpedo-dodge')) { spend(t, 'torpedo-dodge'); ev.push({ e: 'evaded', target: t.uid, roll, need }); continue; }
    sv.count -= 1;
    // Drach Q23: a ship with no torpedo defence system (TDS) takes +1 damage from a torpedo hit. Musashi: -1.
    const dmg = Math.max(0, 1 + Math.floor(rng() * RULES.TORPEDO_DAMAGE_DIE) + (def(s, t).tds ? 0 : RULES.NO_TDS_TORPEDO_BONUS) -
      (has(def(s, t), 'torpedo-armour')?.less ?? 0));
    ev.push({ e: 'torpHit', target: t.uid, dmg, roll, need, salvo: sv.id });
    hurt(s, t, dmg, ev);
  }
}

export function apply(prev: State, a: Action, rng: Rng): { state: State; events: GameEvent[] } {
  if (prev.winner) throw new Error('game over');
  const s = clone(prev);
  const ev: GameEvent[] = [];
  const side = s.active;
  switch (a.t) {
    case 'play': {
      if (!canPlay(s, a.id)) throw new Error(`cannot play ${a.id}`);
      s.hand[side].splice(s.hand[side].indexOf(a.id), 1);
      const sp = specialOf(s, a.id);
      if (sp) { // played and discarded; the only wired effect today is resources this turn
        s.resources += (sp.effect?.n ?? 0) - sp.cost;
        ev.push({ e: 'special', side, id: a.id });
        break;
      }
      s.resources -= s.defs[a.id].cost;
      const uid = `u${s.nextId++}`;
      s.units.push({ uid, id: a.id, side, band: ownLong(side), hp: s.defs[a.id].hp, playedTurn: s.turn, active: false, moved: false,
        fired: [], torpedoed: false, shots: s.defs[a.id].mounts.map(() => 0), turnMounts: [] });
      ev.push({ e: 'played', side, uid, id: a.id });
      break;
    }
    case 'activate': {
      const u = unit(s, a.uid);
      if (!canActivate(s, u)) throw new Error(`cannot activate ${a.uid}`);
      s.resources -= 1;
      u.active = true;
      s.activeUid = u.uid;
      ev.push({ e: 'activated', uid: u.uid });
      break;
    }
    case 'move': {
      const u = unit(s, a.uid);
      if (!canMove(s, u) || !moveTargets(s, u).includes(a.to)) throw new Error(`cannot move ${a.uid} to ${a.to}`);
      ev.push({ e: 'moved', uid: u.uid, from: u.band, to: a.to });
      u.band = a.to;
      u.moved = true;
      break;
    }
    case 'fire': {
      const u = unit(s, a.uid);
      const t = unit(s, a.target);
      if (!canFire(s, u, a.weapon, t)) throw new Error(`cannot fire ${a.weapon} at ${a.target}`);
      u.fired.push(a.weapon);
      // Drach Q8: Basic rules have no roll to hit. Guns always hit.
      const { dmg, base, mod } = damage(def(s, u)[a.weapon]!, def(s, t), def(s, u), a.weapon);
      ev.push({ e: 'hit', uid: u.uid, target: t.uid, weapon: a.weapon, dmg, base, mod });
      hurt(s, t, dmg, ev);
      break;
    }
    case 'torp': {
      const u = unit(s, a.uid);
      if (!canTorp(s, u, a.mount)) throw new Error(`cannot launch mount ${a.mount}`);
      // Drach Q21: each launcher (port, starboard or one central mount) fires its whole salvo once.
      const m = def(s, u).mounts[a.mount];
      const tubes = u.shots[a.mount] ? m.reload : m.tubes; // a reload may carry fewer tubes (Takao 4 a side)
      u.shots[a.mount] += 1;
      u.turnMounts.push(a.mount);
      u.torpedoed = true;
      const count = Math.ceil(tubes / RULES.TUBES_PER_TORPEDO);
      const sv: Salvo = { id: `t${s.turn}-${u.uid}-${a.mount}`, side, band: u.band, count, travelLeft: RULES.TORPEDO_TRAVEL,
        speed: has(def(s, u), 'fast-torpedoes')?.bands ?? 1 };
      s.salvos.push(sv);
      ev.push({ e: 'launched', uid: u.uid, count, salvo: sv.id });
      advanceSalvo(s, sv, rng, ev);
      break;
    }
    case 'end': {
      // Hold the enemy Long: counted at the end of the holder's own turn.
      const holding = s.units.some((u) => u.side === side && u.band === enemyLong(side)) &&
        !(RULES.HOLD_NEEDS_SOLE_CONTROL && enemyIn(s, side, enemyLong(side)));
      s.hold[side] = holding ? s.hold[side] + 1 : 0;
      if (holding) ev.push({ e: 'holding', side, count: s.hold[side] });
      if (s.hold[side] >= RULES.HOLD_LONG_TURNS) {
        s.winner = { side, how: 'hold-long' };
        ev.push({ e: 'win', side, how: 'hold-long' });
        break;
      }
      s.active = other(side);
      s.turn += 1;
      if (s.active === s.first) s.round += 1;
      s.resources = resourcesFor(s.turn, s.round); // unspent resources are discarded
      s.activeUid = undefined;
      for (const u of s.units) Object.assign(u, { active: false, moved: false, fired: [], torpedoed: false, turnMounts: [] });
      ev.push({ e: 'turn', side: s.active, round: s.round, resources: s.resources });
      draw(s, s.active, ev); // Drach Q18: draw 1 at the start of each turn
      checkAnnihilation(s, ev);
      for (const sv of s.salvos.filter((x) => x.side === s.active)) advanceSalvo(s, sv, rng, ev);
      break;
    }
    default:
      throw new Error(`unknown action ${JSON.stringify(a)}`);
  }
  return { state: s, events: ev };
}

// Scripted dice for the tutorial and for tests: returns values so that d6 gives the listed faces.
export const scriptedDice = (faces: number[]): Rng => {
  let i = 0;
  return () => {
    if (i >= faces.length) throw new Error('scripted dice ran out');
    return (faces[i++] - 1) / 6 + 1e-9;
  };
};
// Small seeded PRNG (mulberry32) for the bot simulation and free play.
export const seeded = (seed: number): Rng => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
