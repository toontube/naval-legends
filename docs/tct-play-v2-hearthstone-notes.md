# Tin Cans & Titans play v2: patterns borrowed from Hearthstone

We borrow interaction patterns only. No Hearthstone assets, art, names, sounds or look. Our table stays navy and brass, chart-room style.

Sources: Blizzard's GDC talks on Hearthstone (Eric Dodds and Jason Chayes on making a CCG accessible, GDC 2014; the Hearthstone UI and new player experience talks), the "Juice it or lose it" talk (Jonasson and Purho, 2012), and public write-ups of Hearthstone's first-game tutorial. These are from memory of public talks. Nothing was copied.

## Adopted

| Pattern | What we built | Where |
|---|---|---|
| The board is the whole screen | A match turns the island into a fixed full-viewport table. The page header and card menu sit behind it. A small Menu/Skip button stays. | `PlayGame.tsx`, `.tct-table` |
| Fixed board geometry | Four rangebands at fixed heights computed from the viewport (`layout.ts`). A crowded band shrinks its cards and never grows. | `layout.ts`, `.tct-band` |
| Two portraits | Opponent portrait and speech at the top, your portrait at the bottom (brass officer's cap) | `Portrait`, `PlayerBadge` |
| Resource crystals | Gems next to your portrait, filled = left this turn, plus "3/5" | `.tct-crystals` |
| Big END TURN on the right edge | Brass button, always in the same spot. It glows green when nothing else is playable. Bottom-right on phones. | `.tct-endturn` |
| Hand fanned at the bottom | Cards 140 to 190 px wide on desktop, partly below the screen edge. Hover or focus lifts a card to full view. Phone: cards overlap and a tap opens the card at 70% of screen width with a Play button. | `.tct-hand`, `InspectView` |
| Inspect any card | Hover on desktop (after 450 ms), long-press on phones | `InspectView` |
| Drag to play, arrow to attack | Drag a card to your Long. Drag a ship that can fire and a curved brass arrow follows the pointer. Release it on an enemy to fire. Tap and keyboard still work. | `feel.ts` aim mode |
| Opponent lines as short bubbles | Lines of 12 words or fewer, shown in a bubble next to the opponent portrait, plus short reactions when a ship sinks | `play-lines.json` |
| Juicy feedback | Kept from #28: muzzle flash, shell travel, dice, damage numbers, sinking, shake, foil | `feel.ts` |
| Learn by doing, one idea at a time | Three missions. 1: deploy and fire (guaranteed win). 2: move and torpedoes (guaranteed win). 3: the full battle against the Cadet bot, hints only after 6 s idle. Only the one thing to do glows. A celebrate screen after each mission. | `tutorial.ts` |
| Minimal text | The 19-step text tutorial is gone. The battle log is replaced by a one-line result over the board. | |

## Not adopted (yet)

- Emote wheel for the player: no chat partner worth it vs a bot.
- Sound: needs a muted-by-default design pass.
- Hero powers, mulligan, deck draw: not in the Basic rules.
