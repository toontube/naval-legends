# Plan: "Play vs Drach" for TIN CANS & TITANS

Status: plan only, no code. Owner: Ezra. Date: 2026-12-03.
Page it lives under: https://brvzulu.com/tin-cans-and-titans/ (repo `naval-legends`, Astro 6 + React islands, Vercel).

## The opponent is "Drach", behind one switch

Max decided (2026-12-03): the bot is **Drach**, and the build is written for Drach from day one. Production shows the neutral **"Admiral"** until Drachinifel approves in writing (email is enough, filed in the partner folder). After that, switching takes about a minute and no code change.

**The switch: one setting, `DRACH_PERSONA`.**

- A Vercel environment variable, read once at build time in `src/lib/tct/persona.ts`. Values: `drach` or `admiral`.
- Fails closed: missing, misspelt or anything other than exactly `drach` means `admiral`.
- **Production: `admiral`** until the written OK. **Preview: may be `drach`**, so Max and Drachinifel can review the real thing on a preview URL before approving (preview URLs stay unlisted, and the whole card section is `noindex`, out of the sitemap and not in the main nav).
- `persona.ts` is the only place that knows the persona. It exports `{ id, name, shortName, avatar, linesKey }`; every component reads from it, so no "Drach" or "Admiral" string is hard-coded anywhere else (one test greps the island source for both words).

| | `admiral` (production default) | `drach` (after written OK) |
|---|---|---|
| Opponent name | the Admiral | Drach |
| Avatar | neutral brass anchor badge (ours) | Drachinifel logo/avatar he supplies or approves |
| Tutorial and bot lines | neutral lines written by us | lines in his voice (see below) |
| Menu entry under "Get it" | Play vs the Admiral | Play vs Drach |
| Win screen | You beat the Admiral. | You beat Drach. |
| Card page button | Play vs Drach (coming soon), not a link | Play vs Drach, links to the game |

The card page button text "Play vs Drach (coming soon)" is already approved by Max for the card page as a teaser; it stays a non-link until the switch flips.

**Lines.** One file, `src/data/cards/play-lines.json`. Each line id has both versions:

```json
{
  "fire-first-time": {
    "admiral": "Your ship fired. Main guns reach farther than secondaries.",
    "drach": { "text": "Right, main battery. Note the range: secondaries will not reach that far.", "status": "pending Drach approval", "approvedBy": null }
  }
}
```

First draft lines (placeholders, all **pending Drach approval**, ours not his):

| Line id | Admiral (neutral) | Drach draft, pending Drach approval |
|---|---|---|
| `welcome` | Welcome aboard. Three ships a side, four rangebands. | Right then. Three ships each, four rangebands. Let's see how you handle a battleship. |
| `no-activate-on-play` | A ship cannot act the turn you play it. | She's only just joined the fleet. No activating her until next turn. |
| `pen-vs-arm` | Compare the gun's PEN with the target's ARM to find the damage. | This is where armour matters. Heavy shells against light plating: that will hurt. |
| `torpedo-dodge` | Fast ships can dodge torpedoes. Roll against SPD. | Destroyer speed is your friend here. Roll for it. |
| `win` | You beat the Admiral. | Well fought. That one goes in the after-action report. |

- Draft Drach lines are written by us as placeholders, each with `"status": "pending Drach approval"`. He can rewrite any of them; his edits replace ours word for word.
- Build guard: when `DRACH_PERSONA=drach` **and** the build is production (`VERCEL_ENV=production`), the build fails if any Drach line used by the game has no `approvedBy` (his email date). On preview builds pending lines show, with a small "Draft lines, pending Drach approval" bar at the top of the game.
- Audio: none at launch. If he records lines, recordings are used verbatim, never edited or synthesised, and only for lines he approved.

**Switching to Drach (the one-minute step, after his written OK):**
1. File his email in the partner folder; set `approvedBy` on the approved lines (one commit, or done in the same PR that adds his final text).
2. In Vercel, Project Settings, Environment Variables: set `DRACH_PERSONA=drach` for Production.
3. Redeploy the latest production build. The build guard confirms every line is approved or the deploy fails and production stays on Admiral.

Rolling back is the same in reverse: set `admiral`, redeploy.

This follows the standing rule: no public partner page before the agreement is signed and the partner approves the page in writing.

## Why build it (the Job)

Small Job we serve: *I want to understand how this game plays before I print 15 cards and cut them out.* Today the only way to learn is to read Rules, print, cut, find dice. A playable tutorial removes the print step from the first experience. The value hypothesis: people who finish one tutorial battle sign up for launch news at a higher rate than people who only read the page.

Riskiest assumption: **visitors will start and finish a 5 to 8 minute tutorial on a card-game page they reached from a naval-history site.** Cheapest test: Phase 1 alone, measured with the four events below, before any bot or multiplayer work. Kill or rethink if fewer than 20% of tutorial starts reach the end after 2 weeks of real traffic.

## Phases and effort

| Phase | What ships | Effort (Ezra days) | Gate to start next phase |
|---|---|---|---|
| 0 | Rules engine + tests, no UI. Open rules questions answered by Max/Drach. | 3 | Answers to the blocking questions below |
| 1 | Scripted tutorial: Quickstart fleets, fixed hands, opponent lines (Drach or Admiral per `DRACH_PERSONA`) teach each rule as it fires | 4 | Tutorial completion >= 20% of starts |
| 2 | Free play vs rules-based bot (if/then, no LLM), choose side | 3 | People play more than one game |
| 3 | Win screen: email capture + Follow-on-Kickstarter button | 1 | KS prelaunch URL exists |
| 4 (later) | 2-player online | 6 to 8 | Phase 2 shows repeat play |

Total for 0 to 3: about 11 working days. Phase 3 is small enough to ship with Phase 1 if the KS URL exists by then (the email capture alone can ship without it).

## Stack and placement

- **Route:** `/tin-cans-and-titans/play/` (Astro page using `CardsLayout`, new menu entry under "Get it", label from `persona.ts`: "Play vs the Admiral" in production until the switch, "Play vs Drach" after).
- **UI:** one React island (`client:visible`). React is already a dependency (`@astrojs/react`). No new framework, no game engine, no canvas: cards are the existing `CardImg` renders in the DOM, bands are four CSS columns (rows on mobile).
- **Engine:** pure TypeScript in `src/lib/tct/` with no DOM and no randomness inside (dice come from an injected `rng`). Tested with the repo's existing runner: `node --test 'tests/*.test.ts'`.
- **State:** client only for Phases 1 to 3 (no backend, no accounts, nothing written to a database). Save in `localStorage` so a refresh does not lose a game.
- **Mobile first:** at 390px the four rangebands stack vertically (enemy Long at top, your Long at bottom), cards shrink to the small renders already in `/images/cards/render/sm/`.
- **Bundle budget:** engine + UI under 60 kB gzipped; the page must not slow the card database page (separate route).

## Card data: reuse, do not copy

The engine reads the same JSON the site already renders, so a stat change on a card changes the game:

- Ships: `src/data/cards/ships.json` via `SHIPS` in `src/lib/cards.ts` (`cost`, `hp`, `spd`, `arm`, `main` = [guns, calibre, range], `sec`, `torp`, `tds`, `aa`, `ab`).
- Abilities: `src/data/cards/abilities.json` via `ABILITIES` (draft text only; see open questions).
- Quickstart fleets: the table in `src/data/cards/quickstart.html` (Iowa, Belfast, Fletcher vs Bismarck, Prinz Eugen, Yukikaze). Move this into a small `quickstart.json` the page and the engine both use, so the two cannot drift.
- PEN vs ARM table: the Basic rules table (`rules-basic.html`), encoded once in `src/lib/tct/tables.ts` with a test that checks every cell against the published table.
- Source of truth stays `MOZUMA/CARD-GAME/set-01` (the site copy is read-only, as today).

A boundary parser (`toUnit(ship)`) turns a `Ship` into the engine's `Unit` once, at load, so the engine never sees raw strings like `"3P, 3S"`.

## Rules engine design (Basic rules, set 01)

### State model

```ts
type Side = 'A' | 'B';                       // A = human in Phases 1-3
type Band = 0 | 1 | 2 | 3;                   // 0 = A Long, 1 = A Short, 2 = B Short, 3 = B Long
type Unit = { uid: string; cardId: string; side: Side; band: Band; hp: number;
              playedOnTurn: number; activatedThisTurn: boolean; torpsLeft: TorpMounts };
type Torpedo = { id: string; side: Side; band: Band; turnsLeft: 1 | 2; count: number; targetUid?: string };
type State = {
  turn: number; active: Side; resources: Record<Side, number>;
  hand: Record<Side, string[]>; deck: Record<Side, string[]>;
  units: Unit[]; torpedoes: Torpedo[];
  holdLong: Record<Side, number>;            // consecutive turns holding the enemy Long
  log: Event[]; winner?: { side: Side; how: 'annihilation' | 'hold-long' };
};
```

Illegal states made hard to write: `Band` is a 0 to 3 union, resources are clamped in one function, a unit can only be created by `playShip`.

### Turn and resource flow

One pure reducer: `apply(state, action, rng) => { state, events }`. Actions: `startTurn`, `playShip(cardId)`, `activate(uid)`, `move(uid, toBand)`, `fire(uid, weapon, targetUid)`, `launchTorps(uid, mount, targetUid?)`, `endTurn`.

1. `startTurn`: discard unspent resources, gain resources = turn number (max 12; first turn of the game starts at 1). Move torpedoes one band, resolve torpedo attacks, tick `turnsLeft`. Check the hold-Long counter.
2. Main phase, any order, while resources last: play a ship (pay cost, enters own Long, cannot activate this turn) or activate a ship (pay 1).
3. Activation = optional **move, then fire** (enforced: once a ship fires it cannot move this activation). Move 1 band at SPD 1 to 3, up to 2 at SPD 4 to 6 (SPD 7+ see open questions). Cannot enter a band holding an enemy ship, and cannot pass through one.
4. Fire: main battery at any enemy unit (only adjacent band if range is S); secondary only adjacent band. Damage = calibre + PEN vs ARM modifier from the table, rounded down, floor 0. Torpedoes: once per mount, launched into the next band toward the enemy.
5. `endTurn`: check win conditions, switch side.

Every action returns `events` (`ShipPlayed`, `Moved`, `Hit`, `Sunk`, `TorpedoEvaded`, ...). The UI animates events and the tutorial script listens for them; neither reads engine internals.

### The four rangebands

`0 A Long | 1 A Short | 2 B Short | 3 B Long`. Distance = `abs(a - b)`. "Adjacent" = distance 1. "Toward the enemy" = +1 for A, -1 for B. One helper, `reach(unit, weapon)`, answers range questions everywhere.

### Win conditions

- **Annihilation:** the enemy has no ships in play, in hand or in deck (Quickstart: all three sunk).
- **Hold the enemy Long:** a side has at least one ship in the enemy Long band at the end of its own turn, two of its turns in a row. Counter resets if it loses the band. (Interpretation, see open question 4.)

Checked in exactly one function, `winner(state)`, with a test per condition.

### Randomness

Engine takes `rng: () => number`. Tests use a seeded generator; the tutorial uses a **scripted dice list** so every player sees the same story (the opponent can say "Fletcher dodges the torpedo" and it always happens).

### Tests (written before the engine)

Behaviour tests through `apply()` only: resource gain and cap, cannot activate on the turn played, move limits by speed, blocked bands, main vs secondary reach, every PEN/ARM cell, torpedo travel and dodge thresholds, both win conditions, a full scripted Quickstart game ending in a known winner.

## Phase 1: scripted tutorial

- Fixed fleets and hands from the Quickstart. Human is Allied (Iowa, Belfast, Fletcher), the opponent (Drach or the Admiral) is Axis.
- A script is a list of steps: `{ waitFor: EventMatcher | ActionMatcher, say: lineId, allow: ActionMatcher[] }`. During the tutorial only the allowed actions are clickable; everything else is dimmed. Same engine as free play, so the tutorial cannot teach a rule the engine does not enforce.
- Lines teach each rule the first time it happens: resources, playing a ship into your Long, "cannot activate the turn you play it", activation cost, move then fire, speed bands, blocked bands, main vs secondary reach, PEN vs ARM damage, torpedo launch and dodge, a ship sinking, the hold-Long threat, the win.
- About 14 steps, target 5 to 8 minutes. Skip button always visible.
- Every step has both line versions in `play-lines.json` (neutral Admiral text and draft Drach text marked "pending Drach approval"). Short, no em dashes. Which one shows is decided only by `DRACH_PERSONA`.

## Phase 2: free play vs the rules-based bot

Plain, readable if/then rules, evaluated top to bottom each time the bot has resources. No LLM, no search tree. Deterministic given the dice, so bugs are reproducible.

Per turn:
1. **Win now:** if a move puts a ship into the enemy Long and that completes the 2-turn hold, do it. If any shot sinks the last enemy ship, take it.
2. **Stop a loss:** if an enemy ship sits in the bot's Long (hold counter 1), every ship that can reach it fires at it first; if none can, play the cheapest ship it can afford (it enters the bot's Long and blocks a second turn of the hold if Q5 rules that way).
3. **Play ships:** play the most expensive ship it can afford while keeping 1 resource per ship already in play for activation; if it cannot do both, activate first.
4. **Activate** ships in order: battleships, cruisers, destroyers.
5. **Move:** destroyers advance toward the enemy Short to get secondary and torpedo range; battleships and cruisers with U/VL/L main guns stay in their Long (they reach everything already); ships with S-range main advance.
6. **Target:** shoot the enemy unit that this shot would sink; otherwise the one taking the most damage from this weapon; ties go to the most expensive target.
7. **Torpedoes:** launch when an enemy ship is in the band the torpedoes will enter next turn and the bot's ship is a destroyer or cruiser; keep them otherwise.
8. **End turn.**

Difficulty later is one knob: "Cadet" skips rules 2 and 6 (random target), "Full" uses all of them. (Not called "Admiral", to keep that word for the persona.) Each rule gets one test with a hand-built state.

## Phase 3: win screen

- On a win: "You beat {persona name}." (the Admiral or Drach) with the turn count, a share line, and two buttons:
  - **Email capture:** the existing `/api/subscribe` endpoint (same as the card page form), `source: 'tct-play'`. No new backend, no new list. Unsubscribe and consent stay as they are on that endpoint.
  - **Follow on Kickstarter:** links to the TIN CANS & TITANS Kickstarter prelaunch page with `?ref=bz-play`. **Hidden until that URL exists**; no placeholder link to an unrelated campaign.
- On a loss: "Rematch" plus the same email box (secondary).

## Analytics events

Sent with the `gtag` already loaded in `BaseLayout` (GA4 property `G-8ZH2G98XBT`). No email or personal data in event parameters.

| Event | When | Params |
|---|---|---|
| `tct_tutorial_start` | first tutorial step shown | `entry` (menu, hero, card page) |
| `tct_tutorial_complete` | tutorial win screen shown | `seconds`, `skipped_steps` |
| `tct_signup` | `/api/subscribe` returns ok from the play page | `context` (`win`, `loss`, `tutorial`) |
| `tct_ks_click` | Follow on Kickstarter clicked | `context` |

Extra for diagnosis: `tct_tutorial_step` (`step` number) to see where people drop, and `tct_game_end` (`mode`, `result`, `turns`) for Phase 2. Funnel to watch: start, complete, signup, KS click.

## Phase 4 (later): 2-player online

- The same reducer runs on both clients and on the server; the server is authoritative and rolls the dice.
- Transport: Supabase Realtime (Supabase is already a dependency) with one table `tct_games` holding the action log; a Vercel function validates each action with the engine before appending it. Clients replay the log.
- Join by link (no accounts at first). Rate limit game creation per IP.
- Needs: a migration, RLS policies, an abuse plan, and a Supabase project decision. Estimate 6 to 8 days. Not started until Phase 2 shows people play repeat games.

## Open rules questions (need answers from Drachinifel or Max before Phase 0 ends)

Blocking for the engine:

1. **Damage scale.** "Damage starts at the gun calibre": Iowa's main is 9 x 16" (VH). Is damage 16 + modifier (one shot sinks any set 01 ship; max HP is 17), or per gun, or calibre in some other unit? What do we do with 18.1" (Yamato) and 5.9" / 6.1" secondaries: round down?
2. **Speed 7+.** Movement covers SPD 1 to 3 and 4 to 6. Fletcher and Yukikaze have SPD 7. Two bands, or three?
3. **Weapons per activation.** Can one active ship fire main, secondary and torpedoes in the same activation, or one weapon system per activation?
4. **Hold the enemy Long for 2 turns.** Your own turns or full rounds? Must they be consecutive? Is it checked at the end of your turn or the start?
5. **Blocked Long.** If my ship is in the enemy Long, can the enemy still play a new ship into its own Long? If yes, do both sides then share a band (which the movement rule otherwise forbids)?
6. **Turn number and resources.** Does "turn number" count each player's turn or each round? Does the second player also get only 1 resource on their first turn?
7. **Torpedoes.** Which band do they enter first (the launcher's own band or the next one)? With 10 tubes (Fletcher), is that 10 separate dodge rolls and up to 10D6 damage? Can a P/S split ship fire one side per turn and the other side on a later turn?
8. **Drawing cards.** Basic rules use a 40-card deck but say nothing about the opening hand or drawing. For free play with set 01 (8 ships) we need a hand size and a draw rule, or we limit Phase 2 to "whole fleet in hand" like the Quickstart.
9. **"Run out of cards".** Deck and hand empty, or no ships left in play, hand and deck?

Not blocking (we leave them out of the game until written):

10. Ability cards (Radar, Smokescreen, Sonar, Spotter Aircraft, Night-Fighting, Advanced Radar, Advanced Sonar) are draft text only and the Basic rules mark them "not final". Phase 1 and 2 ignore abilities and say so on screen.
11. AA, TDS and AC are on the cards but only used in the Advanced rules. Ignored in Basic play.
12. Aircraft and submarines: not in set 01's playable rules.

Until we have answers, the engine keeps each of these as a named setting in one file (`src/lib/tct/rulings.ts`) with our provisional choice and the question number, so an answer is a one-line change plus a test update.

## What this plan does not include

- No code, no route, no menu link yet.
- Phase 0 adds `persona.ts`, the build guard and its tests (about half a day, inside the Phase 0 estimate).
- No Drach content in production until his written OK: production stays `DRACH_PERSONA=admiral`, and the build guard blocks unapproved Drach lines (see the top).
- No new email list, backend or database before Phase 4.
