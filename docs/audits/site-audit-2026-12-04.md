# brvzulu.com site audit, 2026-12-04

Read-only audit of production (https://brvzulu.com, deployed from origin/master at 19ea563). No code changed.
Method: impeccable `reference/audit.md` (5 dimensions, P0-P3; the skill's scripts were not run) plus a Growth section.
Tooling: Playwright 1.65 + axe-core (wcag2a/aa, wcag21aa, wcag22aa, best-practice) from the scratchpad, `site/run.mjs`.
Runs: WebKit iPhone 13 (390), Chromium 390 (touch), 768, 1440, and Chromium 390/1440 with `prefers-reduced-motion: reduce`. 60 page loads.
Pages: home/Daily `/`, `/stories/`, 3 articles (`aurora-friendly-fire`, `hms-hood-three-survivors`, `uss-new-orleans-coconut-bow`), `/about/`, `/topics/`, `/topics/us-navy/`, `/topics/royal-navy/`, a 404. `/tin-cans-and-titans/` skipped (own audits).
GA and `/api/subscribe` were blocked in the test browser, so the "ERR_FAILED" console line on every page is ours, not a site bug.

## Audit Health Score

| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 2 | Contrast fails on every page (banner link, Subscribe button, article text); focusable buttons inside `aria-hidden` sticky CTA |
| 2 | Performance | 3 | Chromium LCP 0.3-1.6 s, CLS max 0.044; WebKit LCP 9.7-11.2 s on home and Hood article (unconfirmed, see P2-6) |
| 3 | Theming | 3 | Dark/light tokens work; theme toggle disappears on home at 390 |
| 4 | Responsive | 2 | At 390 the banner CTA is pushed off screen (right edge 498 px), several targets under 24 px |
| 5 | Implementation integrity | 2 | Stale campaign copy in 4 places site-wide, hydration mismatch on the Daily card, broken default OG image |
| | **Total** | **12/20** | **Acceptable (significant work needed)** |

## Implementation integrity verdict

Fail, narrowly. The design system itself is coherent (one nav, one footer, consistent type and card style). What breaks it is content that is no longer true: the site still promotes a Kickstarter "on Oct 27" with "Get notified" five weeks after that date, in the banner, a sticky bar, the home card and an in-article block. A reader sees a site that is not looked after.

## Stale banner: where it shows

"Come On, Texas: the USS Texas graphic novel, on Kickstarter Oct 27. Get notified" is visible on **all 10 audited pages, at all 6 configs** (home, stories, all 3 articles, about, topics, topic US, topic RN, 404), until dismissed (localStorage `bz-ks-texas-dismissed`). It is in the shared layout, so it is on every page of the site. The same stale message also appears in:
- `#sticky-cta` on articles ("Get notified: Come On, Texas on Kickstarter", ref=bz-sticky)
- the in-article block (ref=bz-article)
- the home "Come On, Texas ... Get notified at launch" card (ref=bz-home), next to a "Yamato On Kickstarter Oct 27" tile

Live campaign state could not be checked (Kickstarter returned a Cloudflare challenge). Either way "Oct 27" is in the past.

## Findings

### P0
None.

### P1
1. **Stale campaign copy site-wide** (above). Every page, every viewport. Fix: update to the current state (live / ended / next drop) or remove; drive it from one config value with an end date so it expires on its own.
2. **Default OG image is a 404.** `https://brvzulu.com/images/og-default.jpg` returns 404. Used by home, stories, about, topics, every topic page and 404. Shares of the homepage and topic pages show no image. Articles are fine (`/og/<slug>.png` returns 200).
3. **Banner CTA cut off on mobile.** At 390 (WebKit and Chromium) the banner text truncates and the "Get notified" link sits at x=498, off screen. The only paid-traffic CTA on the site is invisible to mobile readers.
4. **Colour contrast (WCAG 1.4.3), all pages.** axe serious: `#ks-banner-link`, `#subscribe-btn` on every page; article pages 6-10 nodes (a2 worst); "Tap to find out" on the Daily card is near invisible on the photo.
5. **Focusable content inside `aria-hidden`** (axe `aria-hidden-focus`, serious): `#sticky-cta` has `aria-hidden="true"` but contains the CTA and Dismiss buttons. All 3 articles.
6. **Hydration mismatch on the Daily card.** Home throws React error #418. Static HTML renders "BZ #229", client renders "BZ #230": the card is chosen from the date at build time and again in the browser. Crawlers, link previews and no-JS readers get yesterday's card, and the content swaps after load.

### P2
1. **Target size (WCAG 2.5.8)**: 9 "see all" `.home-more` links on `/topics/`; at 390 the banner close, nav brand, theme toggle and "Back to Daily" are under 24 px.
2. `link-in-text-block` on home: the `/submit/` link is distinguished by colour only.
3. `region`: banner content sits outside any landmark (all pages).
4. **Signup capture is weak.** One email field in the footer (plus one in articles), placeholder-only label, no reason to subscribe beyond "No spam", nothing after the Daily card where intent peaks. No RSS feed (`/rss.xml`, `/feed.xml` 404), so no second return channel.
5. **No path into the card game.** 0 links to `/tin-cans-and-titans/` on any audited page. This is correct for now: robots.txt disallows it and the "no public page before partner OK" rule applies. Logged so it is planned once the partner signs, not fixed now.
6. **WebKit LCP 11.2 s (home) and 9.7 s (Hood article)** vs 0.4-1.1 s in Chromium for the same pages. Single run; could be a WebKit image decode or lazy hero. Needs a repeat run before acting.
7. CLS 0.043-0.044 on topic pages at 1440 and 0.01-0.028 on About (fonts swap). Under 0.1 but avoidable.

### P3
1. Theme toggle hidden on home at 390 (present on other pages).
2. 4 of 9 images on the New Orleans article and 1 on Hood have no width/height.
3. Reduced motion: one animation still runs on home with `reduce` set; transitions remain on 6-62 elements per page (hover transitions, acceptable).
4. `/sitemap.xml` redirects to the HTML 404; the real index is `/sitemap-index.xml` (declared in robots.txt, so search engines are fine).
5. Article JSON-LD has `dateModified` equal to `datePublished` everywhere and an Organization author; fine, but a named author would help E-E-A-T.

## Growth

| Check | Result |
|---|---|
| Signup capture | Footer form on all pages, extra one in articles. No label, weak promise, not placed after the Daily card (P2-4) |
| Return visits | Daily card numbered (BZ #230) is a good habit hook; no RSS, no "come back tomorrow" or reminder prompt |
| Links into the card game | None, intentionally (robots + partner rule) |
| Share / OG | Articles: per-story OG PNG, 200. All other pages: broken default image (P1-2). `twitter:card` summary_large_image everywhere |
| Structured data | WebSite (home), CollectionPage (stories, topics), Article + BreadcrumbList (articles), AboutPage; all parse. None on 404 (fine) |
| Sitemap / robots | sitemap-index -> sitemap-0 with 71 URLs; robots allows AI crawlers, blocks the card game; llms.txt present (200) |
| Titles / descriptions | All unique, descriptions 94-160 chars, canonicals correct, 404 returns 404 + noindex. Home title "Bravo Zulu \| Daily Naval History" is generic |
| Headings | One h1 per page everywhere |

## Top 5 fixes by impact (for Max to approve)

1. **Replace or expire the stale Texas copy** in banner, sticky CTA, article block and home card (one config value with an end date). P1-1.
2. **Restore `/images/og-default.jpg`** (or point the default at an existing image). P1-2.
3. **Make the banner CTA visible on mobile** (wrap or shorten copy at 390) and fix its contrast. P1-3, part of P1-4.
4. **Fix contrast tokens** for the Subscribe button, banner link and article secondary text, and drop `aria-hidden` from the sticky CTA (use `inert`/`hidden` when collapsed). P1-4, P1-5.
5. **Pick the Daily card on the client only, or rebuild daily**, so static HTML and hydration agree. P1-6.

## Counts by severity

P0: 0 · P1: 6 · P2: 7 · P3: 5 (18 total)

## Not verified
- Live Kickstarter state (Cloudflare challenge).
- Signup end to end (endpoint blocked on purpose; no write to production).
- Keyboard focus order and screen reader pass by hand (axe only).
- Light theme contrast (runs used the default theme).
- WebKit LCP repeatability (single run).
