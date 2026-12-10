// Every rules number the Basic rules leave open lives here, and only here.
import type { Armour } from './tables.ts';
// Each value is PROVISIONAL: confirm with Drach. The question numbers (Q1..Q9) point at
// "Open rules questions" in docs/tct-play-vs-drach-plan.md. An answer is a one-line change here plus a test update.
export const RULES = {
  // Drach 2026-12-04 (Q7, Q8): Basic guns always hit, no roll. Base damage comes from the calibre-to-damage table
  // (CALIBRE_DAMAGE in tables.ts), then the PEN vs ARM modifier. Special cards' "+1 to hit" does nothing in Basic.
  // PROVISIONAL: confirm with Drach. Every hit deals at least this much (the table can push a light gun below zero).
  MIN_DAMAGE: 1,
  // Drach Q18: shuffle, draw 7 to open, draw 1 at the start of each turn.
  OPENING_HAND: 7,
  // Drach Q23: a ship with no TDS takes +1 damage from a torpedo hit.
  NO_TDS_TORPEDO_BONUS: 1,
  // Q2 PROVISIONAL: confirm with Drach. Bands a ship may move per activation, by SPD. Rules cover 1-3 and 4-6 only.
  MOVE_BANDS: (spd: number): number => (spd <= 3 ? 1 : 2), // SPD 7+ treated like 4-6 (2 bands)
  // Q3 PROVISIONAL: confirm with Drach. One activation may fire main, secondary and torpedoes (rules text says "and").
  ALL_WEAPONS_PER_ACTIVATION: true,
  // Drach Q13 (confirmed): hold the enemy Long for 2 of your own turns, counted at the end of each own turn.
  HOLD_LONG_TURNS: 2,
  // Drach Q12/Q13 (confirmed): you may only enter the enemy Long when no enemy card is there, and the enemy may deploy
  // into their own Long to contest; a contested band does not count toward the hold.
  HOLD_NEEDS_SOLE_CONTROL: true,
  // Q5 PROVISIONAL: confirm with Drach. You may still play a new ship into your Long while an enemy ship sits there;
  // both then share the band. With "false", one destroyer parked in your Long locked you out and won every game
  // for the first player by turn 6 (bot simulation, 144 of 200 games).
  DEPLOY_INTO_OCCUPIED_LONG: true,
  // Drach Q16: resources per ROUND, counting from 1 (both players get the same value), capped at MAX_RESOURCES.
  // TODO(drach-us-stats): no current ship costs 2 or less, so rounds 1 and 2 have nothing to play. New US stats with
  // 1-2 cost cards arrive in a spreadsheet; do not invent stats or patch the curve here until then.
  MAX_RESOURCES: 12,
  // Drach Q21 + printed Basic "torpedoes are single use": a ship fires ONE side (P or S) per turn, each side once per
  // game, so a 3P/3S ship needs two turns to empty both; a central launcher fires all tubes as one shot (optional
  // split fire: not modelled). Q7 PROVISIONAL: confirm with Drach. Tubes are grouped: one torpedo per TUBES_PER_TORPEDO tubes, rounded up
  // (Fletcher 10 tubes = 3 torpedoes). One die per tube would sink anything with one salvo.
  TUBES_PER_TORPEDO: 4,
  // Q7 PROVISIONAL: confirm with Drach. On launch the salvo enters the next band toward the enemy at once,
  // then moves one more band at the start of its owner's next turn, then is removed (2 bands of travel).
  TORPEDO_TRAVEL: 2,
  TORPEDO_DAMAGE_DIE: 6,
  // Evade roll by target SPD (printed table, not provisional).
  EVADE: (spd: number): number => (spd <= 3 ? 6 : spd <= 6 ? 5 : 4),
  // Drach Q15: you lose with no ships in play and none in hand after your final draw (see checkAnnihilation).
  // Not modelled (play is Basic only). Drach's answers, for when an Advanced mode is built:
  // Q24 flooding: +1 damage per Flooding instance on each turn after the first; each turn a 6+ roll repairs one.
  // Q25 criticals: only on hits that do damage. Q26 accuracy: at accuracy range or less, one re-roll of a missed shot.
  // Q8 specials in Basic: only the damage bonus applies. Q20 Basic: one deck plays both modes.
  // Drach's faction sheets (NavCardUSN.xlsx, NavCardIJN.xlsx). Everything below is PROVISIONAL: ask Drach.
  // IJN rates armour 1..6 where USN uses letters. Matched class by class against USN: Yamato 6 ~ Iowa VH,
  // Nagato/Ise/Fuso 5 ~ Colorado/Tennessee H, Kongo 4 ~ Alaska M, Tone/Takao 3 ~ Baltimore L,
  // Mogami/Myoko 2 ~ Northampton/Pensacola VL, destroyers 1 ~ US destroyers NONE.
  ARMOUR_FROM_NUMBER: { 6: 'VH', 5: 'H', 4: 'M', 3: 'L', 2: 'VL', 1: 'NONE' } as Record<number, Armour>,
  // Range letter next to each battery (U/L/M/S), as the number of bands a battery reaches (4 bands, 3 is anywhere).
  // Printed Basic: main reaches any band unless (S) = adjacent; secondary reaches the adjacent band only. The sheets
  // add M on a few secondaries (Yamato, Musashi, Kongo): read as 2 bands. U and L are both read as anywhere.
  RANGE_REACH: { main: { U: 3, L: 3, M: 3, S: 1 }, sec: { U: 3, L: 3, M: 2, S: 1 } } as Record<'main' | 'sec', Record<string, number>>,
  // "Can Reload Torps": each launcher fires one more time per game, with the same tubes unless the card says
  // how many (Takao: "Can Reload 4 Torps PER SIDE"). Never twice in one turn.
  RELOADS: 1,
  // Yudachi "If a friendly ship was sunk last turn": read as during the previous round (the last 2 game turns).
  LUCK_VAMPIRE_TURNS: 2,
} as const;
export type Rules = typeof RULES;
