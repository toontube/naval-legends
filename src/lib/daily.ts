// Which Daily card is "today". Pure and deterministic: the same moment gives the same card and the
// same archive wherever it runs, so it never disagrees with itself between server and browser.

const START = Date.UTC(2026, 3, 19); // BZ #1 = 2026-04-19, days turn over at 00:00 UTC
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DailyPick<T> {
  /** The number shown as "BZ #n". */
  number: number;
  today: T;
  /** Three other cards for "From the archive", shuffled per day. */
  archive: T[];
}

export function pickDaily<T>(cards: T[], now: Date): DailyPick<T> {
  const day = Math.floor((now.getTime() - START) / DAY_MS);
  const n = cards.length;
  const todayIndex = ((day % n) + n) % n;
  const others = cards.filter((_, i) => i !== todayIndex);
  // Seeded Fisher-Yates (LCG seeded by the day) in place of Math.random().
  let seed = (day * 2654435761) >>> 0;
  for (let i = others.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [others[i], others[j]] = [others[j], others[i]];
  }
  return { number: day + 1, today: cards[todayIndex], archive: others.slice(0, 3) };
}
