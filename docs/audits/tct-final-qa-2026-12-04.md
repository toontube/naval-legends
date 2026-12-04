# Tin Cans & Titans final QA, 2026-12-04 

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
| Board-ship inspect opened by itself and stayed (tutorial mission 3) | Pixel 7 | Yes. Root cause was not the long-press timer: hover inspect checked only pointerType 'mouse', so a mouse-type pointer on a hover:none phone opened it and no pointerleave ever closed it. Now also needs (hover: hover) and (pointer: fine) | unit test hoverInspects; Playwright repro fails before, passes after |
| A finished ship's orders panel covered the hand card the hint points at (mission 3) | Pixel 7 | Yes: a ship is deselected once its last order is spent | touch-tap bot plays missions 1-3 to the end on Pixel 7 and iPhone 13, 0 stray inspects |
| Landing: 'or get launch news' (19px tall) and 8 flipped-tile 'Service record' links (18px) under 24px | all | Yes: 44px min-height. Inline links in sentences pass WCAG 2.5.8 (inline exception, no target in the 24px circle) | scan: 0 under 24px on all six devices; tile link 128x44 |
| print-and-play page CLS 0.181 | Pixel 7 | Yes: the reference-sheet note wrapped to 2 lines with the fallback font and 1 with Lora/Inter; it now has its own row reserving 2 lines | CLS 0.004 (cache off, 150ms, 1.6 Mbps) |
| Torpedo chip overlaps a card in a crowded desktop column | 1440 | Yes: layout reserves a 26px chip slot under a column's cards | layout test at 4 sizes; harness checks every battle step, 0 overlaps; d1440-battleA-salvo.png |
| compare page CLS 0.179 | 1920 | No, open (found in the final full run) | pages flow |

Full suite after the fixes (all six devices, pages, battles Allied and Axis, tutorial, reload, keyboard, reduced motion): every battle reached the end screen, no console errors, no chip/card overlap, no tap target under 24px.
Also passed: feedback Send (step 1) to wishlist (step 2) and Skip to wishlist on 1440 and Pixel 7, feedback post carries no email, wishlist shows thanks; axe color-contrast clean on landing, play menu, battle table, end screen (win and loss) on 1440 and Pixel 7.
Also passed (1440 and Pixel 7): goo menu Activate, Move, Fire, Torpedo each applied; desktop targeting arrow drawn, locks on the enemy, drop fires.
Not verified: targeting arrow by touch drag on phones; the harness's own tutorial flow on phones and desktop mission 3 (its click() path stalls; the touch-tap bot is the evidence for phones); contrast on iPhone and desktop 1920.
