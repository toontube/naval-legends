// Factions, sides and Drach's faction sheets (NavCardUSN.xlsx and the IJN, British and German/Italian ones to come).
// Drach 2026-12-04: keep "sides" (Q28), Italy is bundled with Germany (Q29), keep historical names (Q30),
// each base faction = 60 ships + 40 specials (+ generic specials), copies included (Q31), plus one campaign card.
import { WEIGHTS } from './tables.ts';

// One deck per base faction. Several navies can feed one deck (Italy -> Germany/Italy).
export const DECKS = {
  us: { name: 'United States', side: 'Allied' },
  uk: { name: 'United Kingdom', side: 'Allied' },
  de: { name: 'Germany / Italy', side: 'Axis' },
  jp: { name: 'Japan', side: 'Axis' },
} as const;
export type DeckId = keyof typeof DECKS;
// Sides per era. The WW2 pair is the one the play engine uses ('Allied' | 'Axis' in units.ts).
export const SIDES = { ww1: ['Allied', 'Central Powers'], ww2: ['Allied', 'Axis'], coldWar: ['NATO', 'Warsaw Pact'] } as const;
// Navy code (sheet name / CLI argument) -> deck. Drach Q29: Italy plays in the German deck.
export const NAVY_DECK: Record<string, DeckId> = { usn: 'us', rn: 'uk', km: 'de', rm: 'de', ijn: 'jp' };
// Drach Q31. Copies count toward these totals. The campaign card sits outside the main deck.
export const FACTION_DECK = { SHIPS: 60, SPECIALS: 40, CAMPAIGN_CARDS: 1 } as const;

// A sheet cell as the xlsx reader gives it. `italic` matters: Drach marks special cards (extra abilities) in italics.
export type Cell = { v: string; italic: boolean };
export type FactionShip = {
  navy: string; deck: DeckId; name: string; special: boolean;
  cost: number; hp: number; spd: number; arm: string; copies: number;
  extra: Record<string, string>; // every other column, kept verbatim until the engine maps it
};

// Header text (lower case, spaces and punctuation removed) -> field. Add a line here when a new sheet uses a new header.
const ALIASES: Record<string, keyof Omit<FactionShip, 'navy' | 'deck' | 'special' | 'extra'>> = {
  name: 'name', ship: 'name', shipname: 'name', cost: 'cost', pts: 'cost', points: 'cost', hp: 'hp', hull: 'hp',
  hullpoints: 'hp', health: 'hp', spd: 'spd', speed: 'spd', arm: 'arm', armour: 'arm', armor: 'arm', copies: 'copies', qty: 'copies',
  numberindeck: 'copies',
};
// NavCardUSN.xlsx: destroyers carry armour "NONE", below VL. The engine has no NONE row yet (see PR notes).
const ARMOURS: readonly string[] = [...WEIGHTS, 'NONE'];
// NavCardIJN.xlsx rates armour as a whole number (Yamato 6, destroyers 1) where USN uses letters. Kept verbatim:
// the number-to-letter mapping is Drach's call (see PR notes), the engine does not read these files yet.
const isArmour = (a: string) => ARMOURS.includes(a) || /^\d+$/.test(a);
const REQUIRED = ['name', 'cost', 'hp', 'spd', 'arm'] as const;
const key = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

// Boundary: Drach's sheet -> FactionShip[]. Throws with every problem listed, so a bad sheet never half-imports.
export function parseFactionSheet(rows: Cell[][], navy: string): FactionShip[] {
  const deck = NAVY_DECK[navy];
  if (!deck) throw new Error(`unknown navy "${navy}", expected one of ${Object.keys(NAVY_DECK).join(', ')}`);
  // NavCardUSN.xlsx leaves the name header blank, so the header row is the one naming the cost column,
  // and a blank first header means the names. A blank header after a named one is that column's second half
  // (e.g. 'Main Battery' range letter, then the guns), kept as '<name> #2' so no data is dropped.
  const headerAt = rows.findIndex((r) => r.some((c) => ALIASES[key(c?.v ?? '')] === 'cost'));
  if (headerAt < 0) throw new Error('no header row with a cost column (Cost / Pts) found');
  const raw = [...rows[headerAt]].map((c) => c?.v.trim() ?? '');
  const header = raw.map((h, i) => h || (i === 0 ? 'Name' : raw[i - 1] ? `${raw[i - 1]} #2` : ''));
  const field = header.map((h) => ALIASES[key(h)]);
  const missing = REQUIRED.filter((f) => !field.includes(f));
  if (missing.length) {
    throw new Error(`sheet has no column for: ${missing.join(', ')}. Headers found: ${header.filter(Boolean).join(' | ')}. ` +
      'Add the header to ALIASES in src/lib/tct/factions.ts.');
  }
  const errors: string[] = [];
  // A row with a name but no cost, hp, speed or armour is a section label ('US' with the deck total), not a ship.
  const isSection = (r: Cell[]) => ['cost', 'hp', 'spd', 'arm'].every((f) => !(r[field.indexOf(f as never)]?.v.trim()));
  const body = rows.slice(headerAt + 1).map((r, i) => ({ r, line: headerAt + i + 2 }))
    .filter(({ r }) => r.some((c) => c?.v.trim()) && !isSection(r));
  const ships = body.map(({ r, line }) => {
    const at = (f: string) => r[field.indexOf(f as never)];
    const num = (f: string, fallback?: number) => {
      const raw = at(f)?.v.trim() ?? '';
      if (raw === '' && fallback !== undefined) return fallback;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) errors.push(`row ${line}: ${f} "${raw}" is not a number`);
      return n;
    };
    const name = at('name')?.v.trim() ?? '';
    const arm = (at('arm')?.v.trim() ?? '').toUpperCase();
    if (!name) errors.push(`row ${line}: empty name`);
    if (!isArmour(arm)) errors.push(`row ${line}: armour "${arm}" is not one of ${ARMOURS.join('/')} or a whole number`);
    const extra = Object.fromEntries(header.map((h, c) => [h, r[c]?.v.trim() ?? '']).filter(([h, v], c) => h && v && !field[c]));
    return { navy, deck, name, special: !!at('name')?.italic, cost: num('cost'), hp: num('hp'), spd: num('spd'), arm,
      copies: num('copies', 1), extra };
  });
  if (errors.length) throw new Error(`sheet rejected:\n${errors.join('\n')}`);
  return ships;
}

// The ship half of a base faction deck must total FACTION_DECK.SHIPS cards, copies included. Returns problems, [] = ok.
export const checkDeck = (ships: FactionShip[]): string[] => {
  const total = ships.reduce((n, s) => n + s.copies, 0);
  return total === FACTION_DECK.SHIPS ? [] : [`${total} ship cards with copies, a base faction needs ${FACTION_DECK.SHIPS}`];
};
