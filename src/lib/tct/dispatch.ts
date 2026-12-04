// The Dispatch strip's data: one typed line per engine event, and the pacing rules for showing them one at a time.
// Pure: the strip component (components/tct/Dispatch.tsx) owns the timers.
export type DispatchIcon = 'hit' | 'miss' | 'launched' | 'torpHit' | 'evaded' | 'sunk' | 'turn' | 'played' | 'move' | 'hold' | 'win';
export type DispatchTier = 'small' | 'big' | 'sunk';
export type DispatchPart = string | { ship: string };
/** cue: the combat beat the line waits for, so it lands with the impact and not before it (null: post at once). */
export type DispatchLine = {
  icon: DispatchIcon; tier: DispatchTier; side: 'own' | 'enemy'; parts: DispatchPart[]; turn: number;
  cue: 'shot' | 'torp' | 'sink' | 'turn' | null; assertive?: string;
};
export const DWELL: Record<DispatchTier, number> = { small: 700, big: 1400, sunk: 1600 };
export const QUEUE_CAP = 3;
export const dwellMs = (tier: DispatchTier, fast: boolean) => DWELL[tier] * (fast ? 0.5 : 1);
export const plainText = (l: DispatchLine) => l.parts.map((p) => (typeof p === 'string' ? p : p.ship)).join('');
/** Add a line to the waiting queue; lines older than the newest `cap` skip their dwell and go straight to history. */
export function admit<T>(waiting: T[], line: T, cap = QUEUE_CAP): { waiting: T[]; skipped: T[] } {
  const all = [...waiting, line];
  const cut = Math.max(0, all.length - cap);
  return { waiting: all.slice(cut), skipped: all.slice(0, cut) };
}
