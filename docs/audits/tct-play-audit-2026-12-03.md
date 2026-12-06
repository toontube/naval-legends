# Technical audit: TIN CANS & TITANS, Play vs the Admiral

- Target: https://brvzulu.com/tin-cans-and-titans/play/ (production, after PR #25, origin/master 19ea563)
- Code read: src/components/tct/PlayGame.tsx, src/components/tct/play.css, src/lib/tct/*, src/pages/tin-cans-and-titans/play.astro, src/layouts/CardsLayout.astro, src/styles/global.css, src/styles/ttt.css, src/components/Navigation.astro
- Method: Playwright 1.x + axe-core 4.x (wcag2a/2aa/21aa/22aa + best-practice) run against production from a scratch folder. Chromium at 390, 768, 1440, 2560 and WebKit (iPhone 13 profile, 390). Dark and light theme (set through the site's own `nl-theme` key). Reduced motion on and off. The impeccable launcher, detector and audit storage were not run, as asked.
- Visual claims come from DOM measurements (getBoundingClientRect, computed styles, elementFromPoint, PerformanceObserver), not from looking at screenshots.
- Nothing was written to production: the launch-news signup form was not submitted.

## Audit health score

| # | Dimension | Score | Key finding |
|---|-----------|-------|-------------|
| 1 | Accessibility | 3 | Light theme: nav text 1.27:1 and the "hold the Long" warning 3.44:1; footer Subscribe 2.25:1 |
| 2 | Performance | 3 | Lean (75 KB JS gz, LCP under 1 s), but the Admiral's turn shifts the board: worst CLS window 0.116 at 390 |
| 3 | Theming | 2 | Theme toggle is offered, but the card section forces dark tokens; only the nav turns light, and breaks |
| 4 | Responsive Design | 3 | No overflow 320 to 2560, every target 44 px or more; the phone dock swallows vertical swipes |
| 5 | Implementation Integrity | 3 | Off-system blue primary, dead light-theme overrides, stale "1 resource" log line after PR #25 |
| **Total** | | **14/20** | **Good** |

## Implementation integrity verdict

Pass, with drift. The game is one React island with a clear split: rules in src/lib/tct, rendering in PlayGame.tsx, every class prefixed `tct-`, tokens used for surfaces, text and borders. The drift is local and verified:

- The primary action colour is a hard-coded blue (`--tct-primary:#1d4ed8`, pulse `rgba(59,130,246,…)`) while the card section's accent is gold (`--accent:#d9a441` in ttt.css). The game's main button and its focus ring speak two colour languages.
- `[data-theme=light] .tct{--tct-warn:#b45309;--tct-enemy:#b91c1c}` assumes a light surface. The section never renders one (body.cards-section pins dark tokens), so these overrides only lower contrast on dark navy (finding P1-2).
- After PR #25 moved the start to 3 resources, the free battle still opens with the log line "You move first. 1 resource." while the status bar says Resources 3 (verified in all 6 battles).

## Executive summary

- Score 14/20 (Good).
- Issues: P0 0, P1 3, P2 5, P3 4.
- Top issues:
  1. [P1] Light theme nav contrast 1.27:1 to 1.97:1 on every card-section page (theme toggle is in that nav).
  2. [P1] Light theme "You hold / The Admiral holds the Long" warning renders #b45309 on #101b2d, 3.44:1. This is the win-condition warning.
  3. [P1] Footer Subscribe button, white on #d9a441, 2.25:1 (shared footer, shows on this page).
  4. [P2] Unexpected layout shift while the Admiral moves: worst session window 0.116 at 390 (0.064 at 1440).
  5. [P2] On phones a vertical swipe that starts on the dock does not scroll the page (Chromium touch emulation).
- Next steps: fix the light-theme story first (it explains two of the three P1s), then the shift and the swipe, then copy.

## What was exercised

| Flow | Result |
|---|---|
| Tutorial to the end, mouse, Chromium 390 dark, Chromium 1440 light, WebKit iPhone 13 dark | All 19 steps completed, ends in free play with "Tutorial complete" in the log |
| Tutorial to the end, keyboard only (Enter), Chromium 1440 | All 19 steps completed with Enter only; focus was always on the step's main button, visible, with a 3 px solid outline |
| Free battle as Allied and as Axis to the end screen, same 3 configs (6 battles) | All reached the end screen (4 wins, 2 losses). End screen focuses Play again / Rematch. Save key cleared after the end |
| Reload mid-game (step 40 of each battle, 6 times, including mid Admiral turn) | State restored every time (turn, health of every ship). A reload during the Admiral's turn resumes and finishes his turn |
| Touch: tap a hand card, swipe from a ship, a band, a hand card, the dock (Chromium, CDP touch events, 390) | Tap works. Swipes from ship, band and card scroll the page. Swipes from the dock do not (see P2-2) |
| Text zoom 200% (root font-size) at 390 and 1440; reflow at 320x640 and 640x450 (1280x900 at 200%) | No horizontal overflow, no clipped labels; sticky chrome crowds the phone (see P2-4) |
| Focus traps | None: 60 Tab presses leave the island and come back through nav, tabs, board, dock, hand |
| Console | 0 errors, 0 warnings across all runs |

## Measurements

| Metric | Value | Source |
|---|---|---|
| JS transfer (first load) | 75.4 KB gz (client.js 60.3 KB / 186 KB decoded, PlayGame 11.1 KB / 28 KB, other 4 KB) | Resource Timing, Chromium |
| CSS transfer | 13.9 KB gz (CardsLayout 8.1, play 2.9, Footer 2.9) | Resource Timing |
| Fonts | 15.4 KB | Resource Timing |
| LCP | 0.3 to 0.5 s (Chromium, no throttling); 0.8 s with 4x CPU and ~1.6 Mbps / 150 ms network. LCP element is the lead paragraph or h1 | PerformanceObserver |
| CLS on load | 0 to 0.0005 at every width | PerformanceObserver |
| CLS during play, shifts with no recent input | worst session window 0.116 (390), 0.064 (1440); biggest single shift 0.091 during the Admiral's turn | PerformanceObserver, trusted clicks |
| Long tasks | none unthrottled; with 4x CPU: 56, 162, 108 ms at load (hydration), 79 and 161 ms during the tutorial | longtask observer |
| Interaction latency (INP-ish) | worst event 168 ms (button click, 4x CPU) | Event Timing |
| Tap targets | 0 targets under 24x24, 0 under 44x44 in menu, board, dock, hand and end screen at all widths | DOM measurement |
| Horizontal overflow | none at 320, 390, 640, 768, 1440, 2560 | scrollWidth vs clientWidth |
| WebKit LCP | 5.4 to 6.2 s reported; not trusted (headless WebKit LCP timing), excluded | |

## Detailed findings

### P1

**[P1-1] Light theme: nav text almost invisible**
- Location: src/components/Navigation.astro (`[data-theme="light"] .nav` background `rgba(250,250,249,.85)`) combined with src/styles/ttt.css lines 8-16 (`body.cards-section` sets `--text-primary:#eef1f4` and a dark body).
- Category: Accessibility (and Theming)
- Evidence: axe color-contrast, 5 nodes, every width and engine in light theme. Brand 1.27:1 (#eef1f4 on composite #d6d7d8), nav tabs 1.97:1 (#8e9aab on #d6d7d8). Computed style chain confirmed: light translucent nav over the section's dark body, text colour inherited from the section's dark tokens.
- Impact: in light mode the site name and the Daily, Stories, About links, and the theme toggle itself, are close to unreadable. Anyone who picked light mode elsewhere on brvzulu.com lands here in that state.
- Standard: WCAG 1.4.3 Contrast (Minimum)
- Recommendation: decide one rule for the card section (see P2-1). If it stays dark-only, give `.cards-section .nav` the dark nav background in both themes, or hide the toggle in CardsLayout.
- Suggested command: $impeccable colorize

**[P1-2] Light theme: the "hold the Long" warning fails contrast**
- Location: src/components/tct/play.css line 5 (`[data-theme=light] .tct{--tct-warn:#b45309;…}`) used by `.tct-warn` in the status bar (PlayGame.tsx status block).
- Category: Accessibility
- Evidence: rendered colour rgb(180,83,9) on status bar background rgb(16,27,45) in light theme, measured in Chromium: 3.44:1 for .95rem/600 text. Dark theme uses #fbbf24, 10.34:1, which passes. The hold state did not occur naturally in the 6 test battles, so the colour was checked by inserting a `.tct-warn` span into the live status bar; the text and the rule are from the code.
- Impact: the only warning that a side is two turns from winning by holding the Long band is the weakest text on screen in light mode.
- Standard: WCAG 1.4.3
- Recommendation: delete the light-theme override (the section is dark in both themes) or base it on the actual surface token.
- Suggested command: $impeccable colorize

**[P1-3] Footer Subscribe button contrast**
- Location: shared Footer component, `#subscribe-btn` (white on #d9a441, 13 px).
- Category: Accessibility
- Evidence: axe color-contrast 2.24:1 (dark theme run, all widths and WebKit); recomputed 2.25:1.
- Impact: shared chrome, not the game, but it is on this page and on every card page.
- Standard: WCAG 1.4.3
- Recommendation: dark text (#08101c) on the gold, which gives about 7.7:1, or a darker gold.
- Suggested command: $impeccable colorize

### P2

**[P2-1] Theme toggle offered, section ignores it**
- Location: CardsLayout.astro (`<Navigation showThemeToggle />`), ttt.css `body.cards-section{…color-scheme:dark}`, play.css light overrides.
- Category: Theming
- Evidence: in light theme the html element carries light tokens (#fafaf9) while body.cards-section redefines every surface and text token to dark values; computed body background is rgb(8,16,28) in both themes. Only the nav (and the two play.css overrides) react to the toggle.
- Impact: the toggle does nothing useful here and breaks the nav (P1-1) and the warning (P1-2). Root cause of both.
- Recommendation: pick one. Dark-only section: hide the toggle in CardsLayout and drop the `[data-theme=light] .tct` rule. Two themes: add a light variant of the ttt.css token block.
- Suggested command: $impeccable colorize

**[P2-2] Dock swallows vertical swipes on phones**
- Location: play.css `.tct-dock{…max-height:55dvh;overflow:auto;overscroll-behavior:contain}`
- Category: Responsive
- Evidence: Chromium 390 with CDP touch events, page scrolled to 300 so it could move either way. Swipe up and swipe down starting inside the dock (elementFromPoint confirmed the dock): scrollY stayed 300 both times. The dock was not overflowing (scrollHeight 142 = clientHeight 142), so there was nothing to contain. Swipes from a ship, a band and a hand card did scroll the page.
- Impact: the dock is 142 to 223 px of an 844 px phone screen (up to 26%, during the tutorial). A player who drags there to see the enemy band gets no movement and may think the page is stuck. Workaround: drag on the board.
- Not tested: real iOS Safari. Playwright WebKit cannot synthesize a touch scroll, so this is Chromium evidence only.
- Recommendation: only contain overscroll when the dock actually overflows (toggle a class from the existing dock-height effect), or drop `overscroll-behavior` and keep `overflow:auto`.
- Suggested command: $impeccable adapt

**[P2-3] Layout shifts during the Admiral's turn**
- Location: play.css `.tct-band{min-height:52px}` (96px at 900+), `.tct-units` wrap, hand and log below the board.
- Category: Performance
- Evidence: full free battle with trusted clicks, light theme. Shifts with no recent input: 25 at 390 (sum 0.365, worst 5 s session window 0.116), 26 at 1440 (worst window 0.064). Largest single shift 0.091 at 390, during the Admiral's turn, sources: own bands and the hand panel. The bot plays 420 ms apart, outside the input grace window, so these count as real CLS.
- Impact: as the Admiral plays a ship into a band, the band grows and everything under it (dock on desktop stays sticky, but hand and log, and on phones the board itself) jumps while the player is reading.
- Recommendation: reserve band height for the largest unit row (min-height equal to one unit token row at each breakpoint), so a band only grows when a second row is needed.
- Suggested command: $impeccable layout

**[P2-4] Opening log line says 1 resource, the player has 3**
- Location: PlayGame.tsx `startFree`: `setLog([f === 'A' ? 'You move first. 1 resource.' : 'The Admiral moves first.'])`
- Category: Implementation Integrity (content)
- Evidence: all 6 battles opened with "You move first. 1 resource." next to a status bar reading "Resources 3". RULES.STARTING_RESOURCES is 3 (rules.config.ts) since PR #25.
- Impact: the first line a new player reads contradicts the screen, on the exact rule PR #25 changed.
- Recommendation: build the line from `game.resources` (or RULES.STARTING_RESOURCES) instead of a literal.
- Suggested command: $impeccable clarify

**[P2-5] Sticky chrome crowds the phone at 200% text and at desktop zoom**
- Location: CardsLayout nav (56 px, fixed), `.tct-status` (sticky top), `.tct-dock` (sticky bottom, max 55dvh).
- Category: Responsive / Accessibility
- Evidence: at 390x844 with root font-size 200%, the status bar grows from 41 to 113 px and the dock to 324 px; nav + status + dock cover 58% of the viewport. At 640x450 (1280x900 zoomed to 200%, still the phone layout) they cover 49%. At 320x640 normal text: 38%. No overflow and no clipping, so content stays reachable (1.4.4 and 1.4.10 are not failed outright).
- Impact: low-vision players see the board through a slot and scroll for every action.
- Recommendation: let the status bar stop being sticky (or collapse to one line) below a height breakpoint such as `@media (max-height:600px)` and when it wraps past one line; cap the dock lower in short viewports.
- Suggested command: $impeccable adapt

### P3

**[P3-1] Heading order skips a level**: the band headings are h3 directly under the page h1 (no h2), flagged by axe (heading-order, moderate) on every in-game screen. Make the board's bands h2, or add a visually hidden h2 "Battle". Suggested command: $impeccable harden.

**[P3-2] Hard-coded colours in play.css**: 20 distinct colour literals (#fff x5, #b91c1c x3, #7f1d1d x3, blues, reds, greens, rgba gradients). The blue primary and pulse do not match the section's gold accent. Move them to named `--tct-*` tokens that sit next to the ttt.css token block. Suggested command: $impeccable colorize.

**[P3-3] New battle uses the native confirm()**: verified dialog "Leave this battle?". It works with keyboard and screen readers, but it is unstyled, can be suppressed by the browser, and breaks the game's visual language. Suggested command: $impeccable harden.

**[P3-4] 17 tab stops before the game on every pass**: skip link, 5 nav controls, 11 section tabs, then the game. The skip link targets #main, which starts with the section tabs. Point a second skip link (or the existing one on this page) at the game root. Suggested command: $impeccable harden.

## Patterns and systemic issues

- The card section is dark-only in practice but still advertises a light theme. Every light-theme defect found (nav, warning, enemy HP bar at 2.0:1 against its track) comes from that one mismatch.
- Game colours live as literals in play.css rather than tokens, which is how the off-system blue and the light-only overrides got in.
- Layout depends on content count (band height, hand, log), so any bot or animation step moves the page.

## Positive findings

- Keyboard play is excellent: the whole tutorial finishes with Enter alone, focus always lands on the step's one main control, outlines are 3 px and visible, Escape deselects, no traps.
- Every interactive target is at least 44x44 CSS px at every width tested, well above WCAG 2.5.8.
- No horizontal overflow from 320 to 2560 px, light or dark, Chromium or WebKit.
- Save and restore is solid: 6 mid-game reloads, including mid Admiral turn, all restored exactly; finished or broken saves are discarded.
- Reduced motion is handled with intent, not a global kill: pulse becomes a static ring, smooth scroll becomes instant, damage pops fade instead of rising, bot pacing drops to 120 ms.
- Ship tokens carry full accessible names ("BISMARCK, enemy, health 14 of 14, in range"); Fire buttons name weapon and target.
- Lean bundle for a React game (75 KB JS gz), zero load CLS, LCP under a second, no console errors in 9 full runs.

## Recommended actions

1. **[P1] `$impeccable colorize`**: fix the light-theme story for the card section: hide the toggle or give the nav a dark bar there (P1-1), drop the `[data-theme=light] .tct` overrides (P1-2, P2-1), and fix the footer Subscribe contrast (P1-3).
2. **[P2] `$impeccable layout`**: reserve band height so the Admiral's turn stops shifting the board (P2-3).
3. **[P2] `$impeccable adapt`**: let swipes on the phone dock scroll the page (P2-2) and relax sticky chrome in short or zoomed viewports (P2-5).
4. **[P2] `$impeccable clarify`**: build the opening log line from the real resource count (P2-4).
5. **[P3] `$impeccable harden`**: heading order, a skip link to the game, replace confirm() (P3-1, P3-3, P3-4).
6. **[P3] `$impeccable colorize`**: move play.css colour literals into `--tct-*` tokens aligned with the gold accent (P3-2).
7. `$impeccable polish` as the final pass.

## Not verified

- Real devices (no physical iPhone or Android). WebKit runs used the iPhone 13 profile in headless WebKit; WebKit touch scrolling could not be synthesized, so P2-2 is Chromium evidence only.
- Screen reader output (VoiceOver, NVDA): only the accessibility names and live regions in the DOM were checked.
- Visual appearance: no screenshots were viewed; layout claims are DOM measurements.
- The hold-the-Long state never occurred in the 6 battles; its contrast was measured on an inserted element using the real CSS.
- The error state ("Something went wrong") and the signup submission (not submitted, to avoid writing to production).
- Field data (CrUX / RUM): all performance numbers are lab numbers from one machine.
