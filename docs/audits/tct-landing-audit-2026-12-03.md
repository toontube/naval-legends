# TIN CANS & TITANS landing + ship page: technical audit

Date: 2026-12-03. Read-only. Target: production https://brvzulu.com/tin-cans-and-titans/ and /tin-cans-and-titans/yamato/ (with and without `?record=1`). Code read at naval-legends `origin/master` (19ea563). /play/ was out of scope.

## Method

- Code: index.astro, [id].astro, CardViewer.astro, CardImg.astro, CardsLayout.astro, BaseLayout.astro, global.css, ttt.css, hero-fan.ts, tilt.ts, card-motion.ts.
- Playwright (scratchpad install) + axe-core 4.x (wcag2a/2aa/21aa/22aa + best-practice) against production.
- Viewports: Chromium Pixel 5 (393, DPR 2.75), WebKit iPhone 13 (390, DPR 3), Chromium 768, 1440, 2560. Dark and light theme (via the site's `nl-theme` localStorage key). Reduced motion on and off.
- Touch: synthesized with CDP `Input.dispatchTouchEvent` in Chromium mobile emulation. Not tested on a physical device.
- Signup form: validation only. `/api/subscribe` was blocked at the network layer for every run; nothing was submitted.
- The impeccable detector script was NOT run (instructed). Implementation Integrity is judged from code and DOM measurement only.
- Visual claims come from DOM measurements (getBoundingClientRect, computed style). Screenshots were captured but could not be viewed in this session.
- Byte counts are decoded response bodies. Images are exact; text assets (JS, CSS, HTML) are uncompressed sizes, so wire size is smaller.

## Audit Health Score

| # | Dimension | Score | Key Finding |
|---|-----------|-------|-------------|
| 1 | Accessibility | 2 | Text at 200% clips the "Service record" link in all 8 flipped tiles; inline links fail 1.4.1 (1.46:1); focus hides under the sticky filter bar |
| 2 | Performance | 3 | CLS under 0.003 and LCP under 1.5 s warm everywhere; but a 935 KB PNG renders as a 96 px logo |
| 3 | Theming | 2 | The light-theme toggle is offered on card pages, but the section is pinned dark, so only the nav turns light: nav text drops to 1.27:1 |
| 4 | Responsive Design | 2 | Zoom dialog is pinned to the top-left corner (global margin reset); horizontal scroll at 768 px from the filter row |
| 5 | Implementation Integrity | 3 | Coherent system with clean motion code; a global reset silently breaks `<dialog>`, and hero/tile CSS is defined twice |
| **Total** | | **12/20** | **Acceptable** |

## Implementation Integrity Verdict

**Pass, with defects.** The section expresses a specific, consistent system: brushed steel, brass, Anton headings, cards sized by aspect-ratio, motion confined to transform and opacity, a single place for each script concern (tilt.ts, card-motion.ts, hero-fan.ts) with unit-tested pure helpers. Evidence it is not template filler: the fate teaser and service record are real per-ship content, the flip keeps the hidden face `inert`, `?record=1` opens without replaying the flip.

Defects that cost it a point: the site-wide `*{margin:0}` reset (global.css:9-10) overrides the UA `margin:auto` on `<dialog>`, so the zoom view renders in the corner; and the hero, card tile and filter styles are written twice (CardsLayout.astro style block, then overridden by ttt.css), so the first copy is dead weight that misleads the next editor. Detector not run, so there are no deterministic detector findings to separate out.

## Executive Summary

- Audit Health Score: **12/20 (Acceptable)**
- Issues: **P0: 0, P1: 7, P2: 4, P3: 3** (14 total)
- Top issues:
  1. [P1] Zoom dialog sits in the top-left corner, not centered; on iPhone its Close button starts 16 px above the viewport.
  2. [P1] Light theme breaks the nav on every card page (1.27:1 and 1.97:1 contrast) while the content stays dark.
  3. [P1] At 200% text size the fate teaser overflows the card back and the "Service record" link is clipped and unreachable in 8 of 8 tiles.
  4. [P1] Horizontal page scroll at 768 px (filter row is 869 px wide).
  5. [P1] Inline links are colour-only (1.46:1 against body text), and keyboard focus hides under the sticky filter bar.
- Next step: one small `harden` + `adapt` pass fixes the P1s; most are one-line CSS changes.

## Detailed Findings by Severity

### P1

**[P1] Zoom dialog pinned to the top-left corner; Close clipped on iPhone**
- Location: src/styles/global.css:9-10 (`*, *::before, *::after { margin: 0 }`), CardViewer.astro dialog, CardsLayout.astro `.cv-dialog` (line 99).
- Category: Responsive / Implementation Integrity
- Evidence: computed `margin: 0px`, `inset: 0px`, `position: fixed`. Dialog rect at 1440x900: left 0, top 0, 567x840 (Chromium and WebKit). WebKit iPhone 13: top -16, so the Close button rect is [297, -16, 69x40], 16 px above the viewport. Clicking the "backdrop" at (20, 450) lands on the dialog and does not close it; only clicks right of x=567 or below the card hit the backdrop.
- Impact: the full-size card appears jammed into a corner on every ship and ability page; on phones the Close button is partly off-screen.
- Recommendation: `.cv-dialog{margin:auto}` (restores UA centering). Re-check the WebKit -16 px offset after that.
- Suggested command: $impeccable harden

**[P1] Light theme breaks nav contrast on all card pages**
- Location: Navigation `showThemeToggle` in CardsLayout.astro:37; ttt.css:8-16 sets dark tokens on `body.cards-section` regardless of `[data-theme]`.
- Category: Theming / Accessibility
- Evidence: with `nl-theme=light`, body stays rgb(8,16,28) / rgb(238,241,244) at all five viewports, but the nav switches to #d6d7d8. axe: `.nav-brand` #eef1f4 on #d6d7d8 = 1.27:1; nav tabs #8e9aab on #d6d7d8 = 1.97:1 (index and ship, every viewport).
- Impact: any visitor who chose light on the main site arrives at a near-invisible nav; the toggle on this section does nothing visible except break the nav.
- WCAG: 1.4.3 Contrast (Minimum)
- Recommendation: decide one of: hide the toggle on `.cards-section` and pin the nav to the dark tokens there, or build a real light variant. The first is one rule.
- Suggested command: $impeccable colorize

**[P1] 200% text: fate teaser clipped, Service record link unreachable**
- Location: CardsLayout.astro:85-89 (`.tile-face{overflow:hidden}`, `.tile-back` fixed by the card's aspect-ratio).
- Category: Accessibility / Responsive
- Evidence: Pixel 5, root font-size 200%, all 8 ship tiles flipped: back faces overflow by 55-142 px; the link's bottom is below the face in 8/8. At 100% there is no overflow.
- Impact: text-zoom users cannot read the teaser or reach the link (it is clipped, not scrollable).
- WCAG: 1.4.4 Resize Text, 1.4.10 Reflow
- Recommendation: let the back face scroll (`overflow:auto`) or cap the teaser with line-clamp and keep the link outside the clamp; consider `min-height` growth instead of a fixed aspect box for the back.
- Suggested command: $impeccable adapt

**[P1] Horizontal scroll at tablet width (768 px)**
- Location: CardsLayout.astro:178 (`.card-filters{grid-template-columns:1.6fr repeat(4,1fr)}` at min-width 720px) with 7 controls.
- Category: Responsive
- Evidence: 768x1024: document scrollWidth 869 vs clientWidth 768. Resolved columns 209/175/122/155/160 px (select min-content widths), Navy select ends at x=869. No overflow at 390, 1440 or 2560.
- Impact: the whole page pans sideways on iPad portrait and small laptops between about 720 and 880 px.
- Recommendation: `minmax(0,1fr)` columns and `min-width:0` on the selects, or keep the 2-column layout until about 960 px.
- Suggested command: $impeccable adapt

**[P1] Inline links distinguished by colour only**
- Location: index.astro:47 ("Print and play set 01", "Sign up" inside step 4); [id].astro:44 figcaption "Source on Wikimedia Commons". Rule `.cards-section .cards-main a{color:#f0c26a}` (ttt.css:18).
- Category: Accessibility
- Evidence: axe link-in-text-block (serious): #f0c26a vs body text #eef1f4 = 1.46:1; vs caption #8e9aab = 1.71:1. Needs 3:1 or a non-colour cue.
- WCAG: 1.4.1 Use of Color
- Recommendation: underline links inside running text (`p a, li a, figcaption a {text-decoration:underline}`).
- Suggested command: $impeccable harden

**[P1] Footer subscribe button contrast 2.24:1 (ship and ability pages)**
- Location: Footer component `#subscribe-btn` (footer subscribe is on for ship pages, off for the index).
- Category: Accessibility
- Evidence: axe color-contrast: #ffffff on #d9a441, 13 px normal weight = 2.24:1, at every viewport.
- WCAG: 1.4.3
- Recommendation: dark text (#1a1205, as the in-page buttons use) on the gold, or reuse the `.signup button` style.
- Suggested command: $impeccable colorize

**[P1] Keyboard focus hidden under the sticky filter bar**
- Location: CardsLayout.astro:168 (`.card-filters{position:sticky}`), no `scroll-padding-top` anywhere (global.css, ttt.css, CardsLayout).
- Category: Accessibility
- Evidence: 1440x900, Shift+Tab upward through the grid: focused `.tile-flip` rect top 0 / bottom 36 while the stuck filter bar ends at y=168. Fully covered.
- WCAG: 2.4.11 Focus Not Obscured (Minimum)
- Recommendation: `html{scroll-padding-top:calc(var(--nav-height) + <filter bar height>)}` on the card index.
- Suggested command: $impeccable harden

### P2

**[P2] 935 KB PNG shown as a 96 px logo, loaded eagerly**
- Location: index.astro:106 `/images/cards/drach-logo.png` (2500 px natural, `width="96"`, no height, no `loading="lazy"`).
- Category: Performance
- Evidence: 957,273 bytes (content-length). It is 53% of the 1,756 KB of images on the index at 1440 and the largest single asset on the page.
- Recommendation: export a 192 px WebP/PNG (a few KB), add `height`, `loading="lazy"`.
- Suggested command: $impeccable optimize

**[P2] Ship photo: 1920 px JPEG, no srcset, no dimensions**
- Location: [id].astro:43.
- Evidence: yamato.jpg 355 KB, 1920 px natural, rendered 361 px wide on Pixel 5 and 1128 px at 1440. No width/height attributes (lazy and below the fold, so measured CLS stayed at 0.000-0.002).
- Recommendation: 800/1280/1920 srcset with `sizes`, plus width/height.
- Suggested command: $impeccable optimize

**[P2] Phone menu row: the current tab starts off-screen**
- Location: CardsLayout.astro:58 (phone `.cards-tabs` horizontal scroll row).
- Evidence: Pixel 5: row scrollWidth 1287 vs 359 visible; the active "Cards" link sits past the right edge on load. The row itself works: a synthesized touch swipe scrolled it 480 px, and keyboard focus on the last link scrolls it into view.
- Impact: on phones nothing in the visible strip says which page you are on.
- Recommendation: scroll the active link into view on load (`scrollIntoView({inline:'center',block:'nearest'})`) or order the group so the active one leads.
- Suggested command: $impeccable layout

**[P2] Primary CTA below the fold on phones**
- Location: ttt.css:132 (phone hero order: line, fan, CTA, sub).
- Evidence: "Print and play Set 01" top at 768 px vs viewport 727 (Pixel 5); 765 vs 664 (iPhone 13). Hero height 875-878 px.
- Recommendation: shrink the fan on short viewports (`--cw` tied to `svh`) or move the CTA above it.
- Suggested command: $impeccable layout

### P3

**[P3] Google Analytics on a noindex, unlaunched section**
- gtag.js is 534 KB decoded (largest script by far; site code is about 5 KB). Loaded after `load`, so it did not affect LCP. Worth a decision while the section is private.
- Suggested command: $impeccable optimize

**[P3] Duplicated section CSS and hard-coded colours**
- `.hero`, `.card-tile`, `.card-filters`, `.btn` are styled in CardsLayout.astro and restyled in ttt.css; the first copies are dead. Card styles carry 77 hex literals and 34 rgba() literals (ttt.css 39+19, CardsLayout 38+15); the brass/navy record palette (#b08d4a, #c9a75e, #e8c77a, #0a1424, #e9dfc6) repeats in tile back, service record and buttons without tokens. `.how-art span` uses `#fff` inline.
- Suggested command: $impeccable distill

**[P3] Signup feedback not tied to the field**
- Native validation works (empty: "Please fill out this field."; "abc": missing '@'), `role="status"` message exists, but the error text is not linked with `aria-describedby` and "a@b" is accepted client-side. Not submitted in this audit.
- Suggested command: $impeccable harden

## Exercised and passing (verified)

- Hero deal-in runs once and is CSS only; with reduced motion `fan-float` has `animation-name: none` and no deal.
- Idle cost, hero visible, 10 s at 1440: TaskDuration 30 ms total, 0 layouts, 0 long tasks; running animations are the three `fan-bob` floats only.
- Off-screen pause: after scrolling away, `.hero-fan.is-paused` is set, 0 running animations, TaskDuration 2 ms over 10 s.
- Mouse parallax: pointer at the fan's top-right corner sets `--px 0.980 / --py -0.947`; leaving the hero resets to 0. Hover lifts the card under the cursor (scale 1.048, -23 px) and pushes neighbours 17 px apart.
- Grid scroll-reveal: 11 of 15 tiles visible at load, 15 of 15 after scrolling, none left invisible.
- Grid flip: `aria-pressed` toggles, back loses `inert`, front gains it, teaser and link render; link goes to `/uss-iowa/?record=1`, which opens on the service record without the flip animation (all 5 viewports, both themes, both motion settings).
- Zoom dialog keyboard: Enter on Zoom opens it with focus on Close; Esc closes and focus returns to Zoom (Chromium, WebKit desktop, WebKit iPhone).
- Ship page flip by keyboard (Space): record shown, label becomes "Show the card"; Tab then continues through the page.
- Tab order on the index is logical (skip link, nav, section tabs, hero CTA, how-to links, filters, then tile name and flip button per card), and every stop has a visible 2 px brass outline.
- Touch scroll: synthesized vertical swipes over the hero fan (scrollY 0 to 445) and over grid cards (2564 to 2919) scroll the page; tilt and parallax ignore touch by design.
- Tap targets: no WCAG 2.5.8 failures. Undersized targets (theme toggle 24x26, hero link 19 px tall, nav brand 23 px tall) all pass on spacing.
- Layout stability: CLS 0.0000 to 0.0020 on both pages at every viewport and setting. LCP 0.45 to 1.44 s warm (one cold WebKit iPhone first load measured 5.8 s, a cache-cold outlier, not repeated).
- Overflow: none at 390, 1440, 2560 on either page.
- Stat tooltips: the ship page has none in the current build; stats are a plain table with spelled-out labels ("Speed (SPD)"), so there was nothing to test.

## Patterns & Systemic Issues

- Global resets and site-level components leak into the section: the `*{margin:0}` reset breaks `<dialog>`, and the shared Navigation and Footer bring a theme toggle and a white-on-gold button that the section's forced-dark palette does not account for.
- Fixed-size card faces hold variable-length text (tile back, service record). Fine at 100%, breaks under text zoom. Any text placed on a card face needs a scroll or clamp strategy.
- Colour is the only link cue in running text across the section.
- Brass/navy "record" palette lives as literals in three places instead of tokens.

## Positive Findings

- Motion is disciplined: transform/opacity only (one caveat: `will-change:transform` sits on every `.t-tilt-card` at rest, 20+ layers on the index; minor, no jank measured), pausing via IntersectionObserver and visibilitychange, reduced-motion variants that keep state changes visible (cross-fade flip instead of rotate).
- No layout shift anywhere: aspect-ratio boxes and width/height on every card image; the Anton swap uses a metric-matched fallback.
- Flip pattern is accessible: button with `aria-pressed` and a ship-specific label, hidden face `inert`, no nested interactive elements.
- Native `<dialog>` with `form method="dialog"`, so Esc and focus return come for free.
- Good tap target sizing on form controls (44 px) and spacing elsewhere.
- Testable pure helpers (`nextSheen`, `tiltFromPointer`, `revealDelay`) with unit tests in the repo.

## Recommended Actions

1. **[P1] `$impeccable harden`**: `.cv-dialog{margin:auto}` and recheck WebKit iPhone offset; underline links in running text; `scroll-padding-top` for the sticky filter bar; footer subscribe button dark text.
2. **[P1] `$impeccable colorize`**: hide the theme toggle on `.cards-section` and pin the nav to the dark tokens (or ship a real light variant).
3. **[P1] `$impeccable adapt`**: filter row `minmax(0,1fr)` so 720-880 px stops panning; make tile backs survive 200% text (scroll or clamp, link always reachable).
4. **[P2] `$impeccable optimize`**: replace the 935 KB Drachinifel PNG with a 192 px lazy WebP; srcset and dimensions for ship photos; decide on gtag for this private section.
5. **[P2] `$impeccable layout`**: phone tab row starts on the active tab; bring the hero CTA above the fold on phones.
6. **[P3] `$impeccable distill`**: delete the dead duplicate hero/tile CSS in CardsLayout.astro and move the brass/navy literals into tokens.
7. **`$impeccable polish`**: final pass after fixes.

You can ask me to run these one at a time, all at once, or in any order you prefer. Re-run `$impeccable audit` after fixes to see the score improve.
