# Tin Cans & Titans final QA, 2026-12-04 (WIP)

Harness: Playwright device descriptors iPhone 13, iPhone SE (WebKit), Pixel 7, Galaxy S9+ (Chromium), desktop 1440x779 and 1920x1080, against local `astro preview`. /api/subscribe mocked by route interception. Screenshots in the run's scratch folder, not committed.

| Issue | Device | Fixed? | Evidence |
|---|---|---|---|
| Board stats covered the whole card art on phones | iPhone 13, all phones | Yes: one-line strip under the card (HP bar, gun, torpedoes, 12px) | a2/iphonese-battleA-mid.png |
| Hand cards overlapped (11px) and names were hidden | iPhone 13 | Yes: scroll row of tiles with snap, name + HP + SPD in 12px text | dbg3.png |
| END TURN could sit over hand cards | phones | Yes: hand row stops 96px before END TURN | geometry check |
| Desktop hover inspect covered Your Long | 1440, 1920 | Yes: hand hover shows it on the right, ship hover on the far half | layout test |
| Whole band scrolled sideways (labels cut to "HORT", "ONG") | iPhone SE, iPhone 13 | Yes: board and bands overflow:clip | geometry before/after (-42px to 4px) |
| Turn/result toast blocked taps on the ship under it, 4 lines tall on phones | iPhone SE | Yes: pointer-events none, 12px one-line style | a2 run |
| Speed button 36px tall | desktop | Yes: 44px | tap target check |
| Inspect stays open after Play, or a board-ship inspect opens after a tap (tutorial mission 3) | Pixel 7 | NO, open: inspect shows "Yours" so it came from the long-press timer on a board ship | dbg3.png |
| Landing: 1-9 link/button targets under 24px | all | No, not yet identified | pages flow |
| print-and-play page CLS 0.181 | Pixel 7 | No | pages flow |
| Torpedo chip overlaps a card in a crowded desktop column | 1440 | No | base/d1440-battleA-mid.png |

Passed on desktop 1440 and 1920: full battle Allied and Axis to the end screen, reload mid-game and during the Admiral's turn, reduced motion battle, keyboard-only battle, no console errors.
Not run to completion: tutorial mission 3 (harness only follows cues), feedback step 1 to wishlist step 2, goo menu Move/Fire/Torpedo each, targeting arrows, contrast measurement, phone full-suite rerun after the last fixes.
