// Every rules number the Basic rules leave open lives here, and only here.
// Each value is PROVISIONAL: confirm with Drach. The question numbers (Q1..Q9) point at
// "Open rules questions" in docs/tct-play-vs-drach-plan.md. An answer is a one-line change here plus a test update.
export const RULES = {
  // Q1 PROVISIONAL: confirm with Drach. Rules text: "damage starts at the gun calibre". Read literally,
  // Iowa's 16" deals 15+ to a battleship with 14 to 15 health: one shot ends the duel. We scale calibre:
  // base = floor(calibre / CALIBRE_DIVISOR), then add the PEN vs ARM modifier (the printed table, unchanged).
  // Set CALIBRE_DIVISOR to 1 and MIN_DAMAGE to 0 to get the literal rule back. See scripts/tct-sim.ts for game lengths.
  CALIBRE_DIVISOR: 3,
  // Q1 PROVISIONAL: confirm with Drach. Every hit deals at least this much, so a light gun can still scratch a battleship.
  MIN_DAMAGE: 1,
  // Q1b PROVISIONAL: confirm with Drach. Basic rules have no roll to hit, so every gun battle is decided by who shoots
  // first (bot simulation: the same side won 100% of games). We borrow the Advanced rules' "roll to hit": one D6 per
  // battery shot, hit on GUN_HIT_ON or more. Set to 1 for the literal Basic rule (always hits).
  GUN_HIT_ON: 3,
  // Q2 PROVISIONAL: confirm with Drach. Bands a ship may move per activation, by SPD. Rules cover 1-3 and 4-6 only.
  MOVE_BANDS: (spd: number): number => (spd <= 3 ? 1 : 2), // SPD 7+ treated like 4-6 (2 bands)
  // Q3 PROVISIONAL: confirm with Drach. One activation may fire main, secondary and torpedoes (rules text says "and").
  ALL_WEAPONS_PER_ACTIVATION: true,
  // Q4 PROVISIONAL: confirm with Drach. Hold the enemy Long: counted at the end of your own turn, consecutive own turns.
  HOLD_LONG_TURNS: 2,
  // Q4/Q5 PROVISIONAL: confirm with Drach. "Occupy" means sole control: a band shared with an enemy ship does not count.
  HOLD_NEEDS_SOLE_CONTROL: true,
  // Q5 PROVISIONAL: confirm with Drach. You may still play a new ship into your Long while an enemy ship sits there;
  // both then share the band. With "false", one destroyer parked in your Long locked you out and won every game
  // for the first player by turn 6 (bot simulation, 144 of 200 games).
  DEPLOY_INTO_OCCUPIED_LONG: true,
  // Q6 PROVISIONAL: confirm with Drach. Which clock is "the turn number of the game"?
  // 'round': both players get N in round N. 'turn': every player turn counts (1, 2, 3, ...), so the second player gets 2
  // on their first turn. We use 'turn': it halves the dead opening and offsets the first-mover edge (see sim results).
  RESOURCE_CLOCK: 'turn' as 'turn' | 'round',
  // PROVISIONAL: confirm with Drach (Q9; Max approved start at 3). Resources = STARTING_RESOURCES + clock - 1, capped at
  // MAX_RESOURCES: 3, 4, 5, ... (the old 1, 2, 3 curve shifted by two). Turns 1 and 2 used to have nothing affordable
  // (cheapest ship costs 3) and players thought the game was dead. Bot sim, 200 games: win split and first-player
  // rate unchanged (Allied 84 / Axis 116, first player 114), games one round shorter (11.7 -> 10.7). The other
  // option, max(clock, 3), dropped Allied to 68 wins and raised first player to 120.
  STARTING_RESOURCES: 3,
  MAX_RESOURCES: 12,
  // Q7 PROVISIONAL: confirm with Drach. Tubes are grouped: one torpedo per TUBES_PER_TORPEDO tubes, rounded up
  // (Fletcher 10 tubes = 3 torpedoes). One die per tube would sink anything with one salvo.
  TUBES_PER_TORPEDO: 4,
  // Q7 PROVISIONAL: confirm with Drach. On launch the salvo enters the next band toward the enemy at once,
  // then moves one more band at the start of its owner's next turn, then is removed (2 bands of travel).
  TORPEDO_TRAVEL: 2,
  TORPEDO_DAMAGE_DIE: 6,
  // Evade roll by target SPD (printed table, not provisional).
  EVADE: (spd: number): number => (spd <= 3 ? 6 : spd <= 6 ? 5 : 4),
  // Q8 PROVISIONAL: confirm with Drach. No deck, no draw: each side holds its whole fleet in hand (like the Quickstart).
  // Q9 PROVISIONAL: confirm with Drach. "Run out of cards" = no ships in play and none in hand.
} as const;
export type Rules = typeof RULES;
