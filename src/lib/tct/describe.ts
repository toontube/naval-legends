// Plain-language text for actions and events, shared by the UI log and the action buttons.
import { legal, type Action, type GameEvent, type State } from './engine.ts';
export const BAND_NAME = ['your Long', 'your Short', 'enemy Short', 'enemy Long'] as const;
const nm = (s: State, uid: string) => {
  const u = s.units.find((x) => x.uid === uid);
  return u ? s.defs[u.id].name : 'the ship';
};
export function actionLabel(s: State, a: Action): string {
  switch (a.t) {
    case 'play': return `Play ${s.defs[a.id].name} (cost ${s.defs[a.id].cost})`;
    case 'activate': return `Activate ${nm(s, a.uid)} (cost 1)`;
    case 'move': return `Move to ${BAND_NAME[a.to]}`;
    case 'fire': return `Fire ${a.weapon === 'main' ? 'main battery' : 'secondary'} at ${nm(s, a.target)}`;
    case 'torp': {
      const u = s.units.find((x) => x.uid === a.uid);
      const split = u && s.defs[u.id].mounts.length > 1;
      return `Launch torpedoes${split ? (a.mount ? ' (starboard)' : ' (port)') : ''}`;
    }
    case 'end': return 'End turn';
  }
}
// `before` is the state the event happened in (names of sunk ships are still there), `you` the human side,
// `opp` the opponent's name at sentence start (WHO[persona].Name).
export function eventText(before: State, after: State, e: GameEvent, you: 'A' | 'B', opp: string): string | null {
  const n = (uid: string) => nm(before, uid) !== 'the ship' ? nm(before, uid) : nm(after, uid);
  switch (e.e) {
    case 'turn': return e.side === you ? `Your turn. ${e.resources} resources.` : `${opp}'s turn. ${e.resources} resources.`;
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
  if (acts.some((a) => a.t === 'play')) return { text: 'Play a ship from your hand.', endTurn: false };
  return { text: 'Not enough resources. End your turn to gain more.', endTurn: true };
}
