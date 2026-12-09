// Plain-language text for actions and events, shared by the UI log and the action buttons.
import { legal, type Action, type GameEvent, type State } from './engine.ts';
import { BIG_HIT } from './feel.ts';
import type { DispatchLine } from './dispatch.ts';
export const BAND_NAME = ['your Long', 'your Short', 'enemy Short', 'enemy Long'] as const;
const nm = (s: State, uid: string) => {
  const u = s.units.find((x) => x.uid === uid);
  return u ? s.defs[u.id].name : 'the ship';
};
export function actionLabel(s: State, a: Action): string {
  switch (a.t) {
    case 'play': return s.specials?.[a.id] ? `Play ${s.specials[a.id].name}` : `Play ${s.defs[a.id].name} (cost ${s.defs[a.id].cost})`;
    case 'activate': return `Activate ${nm(s, a.uid)} (cost 1)`;
    case 'move': return `Move to ${BAND_NAME[a.to]}`;
    case 'fire': return `Fire ${a.weapon === 'main' ? 'main battery' : 'secondary'} at ${nm(s, a.target)}`;
    case 'torp': {
      const u = s.units.find((x) => x.uid === a.uid);
      const ms = u ? s.defs[u.id].mounts : [];
      return `Launch torpedoes${ms.length > 1 ? ` (${({ P: 'port', S: 'starboard', C: 'centreline' })[ms[a.mount].side]})` : ''}`;
    }
    case 'end': return 'End turn';
  }
}
// `before` is the state the event happened in (names of sunk ships are still there), `you` the human side,
// `opp` the opponent's name at sentence start (WHO[persona].Name).
const cardName = (s: State, id: string) => s.specials?.[id]?.name ?? s.defs[id].name;
export function eventText(before: State, after: State, e: GameEvent, you: 'A' | 'B', opp: string): string | null {
  const n = (uid: string) => nm(before, uid) !== 'the ship' ? nm(before, uid) : nm(after, uid);
  switch (e.e) {
    case 'turn': return e.side === you ? `Your turn. ${e.resources} resources.` : `${opp}'s turn. ${e.resources} resources.`;
    case 'drew': return e.side === you ? `You draw ${cardName(after, e.id)}.` : `${opp} draws a card.`;
    case 'special': { const sp = after.specials?.[e.id]; return `${e.side === you ? 'You play' : `${opp} plays`} ${sp?.name ?? 'a special card'}${sp?.effect ? `: +${sp.effect.n} resources this turn` : ''}.`; }
    case 'played': return `${e.side === you ? 'You play' : `${opp} plays`} ${after.defs[e.id].name}.`;
    case 'moved': return `${n(e.uid)} moves to ${BAND_NAME[you === 'A' ? e.to : 3 - e.to]}.`;
    case 'hit': return `${n(e.uid)} hits ${n(e.target)} for ${e.dmg} (${e.base} ${e.mod >= 0 ? '+' : '-'} ${Math.abs(e.mod)} PEN vs ARM${e.base + e.mod < e.dmg ? ', minimum 1' : ''}).`;
    case 'miss': return `${n(e.uid)} misses ${n(e.target)} (rolled ${e.roll}, needed ${e.need}).`;
    case 'sunk': return `${n(e.uid)} sinks!`;
    case 'launched': return `${n(e.uid)} launches ${e.count} torpedo${e.count > 1 ? 'es' : ''}.`;
    case 'evaded': return `${n(e.target)} dodges a torpedo (rolled ${e.roll}, needed ${e.need}).`;
    case 'torpHit': return `Torpedo hit on ${n(e.target)} for ${e.dmg}.`;
    case 'holding': return `${e.side === you ? 'You hold' : `${opp} holds`} the enemy Long (${e.count} of 2).`;
    case 'win': return e.side === you ? 'You win!' : `${opp} wins.`;
    default: return null;
  }
}

// What to do next when no ship is selected. Built from the legal actions, so it never asks for an impossible move.
export function turnHint(s: State): { text: string; endTurn: boolean } {
  const acts = legal(s);
  if (acts.some((a) => a.t === 'activate')) return { text: 'Select one of your ships to act with it.', endTurn: false };
  if (acts.some((a) => a.t === 'play')) return { text: 'Play a card from your hand.', endTurn: false };
  return { text: 'Not enough resources. End your turn to gain more.', endTurn: true };
}

// One Dispatch strip line per event (see lib/tct/dispatch.ts). `before` names ships that have already sunk.
export function dispatchLine(before: State, after: State, e: GameEvent, you: 'A' | 'B', opp: string): DispatchLine | null {
  const n = (uid: string) => ({ ship: nm(before, uid) !== 'the ship' ? nm(before, uid) : nm(after, uid) });
  const sideOf = (uid: string) => (before.units.find((u) => u.uid === uid) ?? after.units.find((u) => u.uid === uid))?.side;
  const rel = (side: 'A' | 'B' | undefined): 'own' | 'enemy' => (side === you ? 'own' : 'enemy');
  const foe = (side: 'A' | 'B' | undefined) => rel(side === 'A' ? 'B' : side === 'B' ? 'A' : undefined);
  const turn = after.turn;
  const L = (icon: DispatchLine['icon'], side: DispatchLine['side'], parts: DispatchLine['parts'], tier: DispatchLine['tier'] = 'small', cue: DispatchLine['cue'] = null): DispatchLine =>
    ({ icon, tier, side, parts, turn, cue });
  switch (e.e) {
    case 'hit': return L('hit', rel(sideOf(e.uid)), [n(e.uid), ' hits ', n(e.target), `  -${e.dmg}`], e.dmg >= BIG_HIT ? 'big' : 'small', 'shot');
    case 'miss': return L('miss', rel(sideOf(e.uid)), [n(e.uid), ' misses ', n(e.target), ` (rolled ${e.roll}, needed ${e.need})`], 'small', 'shot');
    case 'launched': return L('launched', rel(sideOf(e.uid)), [n(e.uid), ` launches ${e.count} torpedo${e.count > 1 ? 'es' : ''}`]);
    case 'torpHit': return L('torpHit', foe(sideOf(e.target)), ['Torpedo hits ', n(e.target), `  -${e.dmg}`], e.dmg >= BIG_HIT ? 'big' : 'small', 'torp');
    case 'evaded': return L('evaded', rel(sideOf(e.target)), [n(e.target), ` evades torpedo (rolled ${e.roll}, needed ${e.need})`], 'small', 'torp');
    case 'sunk': return { ...L('sunk', foe(sideOf(e.uid)), [n(e.uid), ' sunk. Stop.'], 'sunk', 'sink'), assertive: `${n(e.uid).ship} sunk.` };
    case 'turn': return e.side === you
      ? { ...L('turn', 'own', [`Your watch. ${e.resources} resources`], 'small', 'turn'), assertive: `Your turn, ${e.resources} resources.` }
      : L('turn', 'enemy', [`${opp}'s watch. ${e.resources} resources`], 'small', 'turn');
    case 'played': return L('played', rel(e.side), [n(e.uid), ' joins the line']);
    case 'special': return L('played', rel(e.side), [`${e.side === you ? 'You play' : `${opp} plays`} ${after.specials?.[e.id]?.name ?? 'a special card'}`, after.specials?.[e.id]?.effect ? `  +${after.specials[e.id].effect!.n} resources` : '']);
    case 'moved': return L('move', rel(sideOf(e.uid)), [n(e.uid), ` moves to ${BAND_NAME[you === 'A' ? e.to : 3 - e.to]}`]);
    case 'holding': return L('hold', rel(e.side), [`${e.side === you ? 'You hold' : `${opp} holds`} the enemy Long (${e.count} of 2)`]);
    case 'win': return L('win', rel(e.side), [e.side === you ? 'You win the battle' : `${opp} wins the battle`], 'big');
    default: return null;
  }
}
