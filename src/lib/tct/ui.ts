// Pure helpers for the play screen: what to highlight for the selected ship and what to pop over a ship after an
// action. Both read engine output only (legal actions, events), so the board shows exactly what the rules allow.
import type { Action, Band, GameEvent } from './engine.ts';
import type { ShipDef } from './units.ts';

export type Pop = { uid: string; text: string; kind: 'hit' | 'miss' | 'sunk' };
export function popsFrom(events: GameEvent[]): Pop[] {
  const out: Pop[] = [];
  for (const e of events) {
    if (e.e === 'hit' || e.e === 'torpHit') out.push({ uid: e.target, text: `-${e.dmg}`, kind: 'hit' });
    else if (e.e === 'miss') out.push({ uid: e.target, text: 'Miss', kind: 'miss' });
    else if (e.e === 'evaded') out.push({ uid: e.target, text: 'Dodged', kind: 'miss' });
    else if (e.e === 'sunk') out.push({ uid: e.uid, text: 'Sunk', kind: 'sunk' });
  }
  return out;
}

export function reachOf(acts: Action[], uid: string | null): { bands: Band[]; targets: string[] } {
  const bands: Band[] = [];
  const targets: string[] = [];
  for (const a of acts) {
    if (a.t === 'move' && a.uid === uid && !bands.includes(a.to)) bands.push(a.to);
    if (a.t === 'fire' && a.uid === uid && !targets.includes(a.target)) targets.push(a.target);
  }
  return { bands, targets };
}

/** The real-text stat strip on a board card: [label, value] pairs. The printed numbers are too small at table size. */
export function unitStats(d: ShipDef): [string, string][] {
  const tubes = d.mounts.reduce((a, b) => a + b.tubes, 0);
  return [['SPD', String(d.spd)], ['ARM', d.arm], ['GUN', d.main ? `${d.main.guns}x${d.main.calibre}` : '-'], ['TRP', tubes ? String(tubes) : '-']];
}

// React key per card in a hand: the id plus which copy it is ("uss-fletcher#2"). Decks hold several copies of one
// ship, and `key={id}` made React duplicate and drop hand cards (Drach, free play).
export function handKeys(ids: string[]): string[] {
  const seen: Record<string, number> = {};
  return ids.map((id) => `${id}#${(seen[id] = (seen[id] ?? 0) + 1)}`);
}
