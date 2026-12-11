# Tin Cans & Titans: ship card print files

Re-run after any new or changed sheet from Drach:

```
npm run tct:import -- /Users/max/MOZUMA/CARD-GAME/rules/navcard-usn.xlsx usn   # per sheet; updates src/data/cards/factions/
/Users/max/MOZUMA/CARD-GAME/set-01/.venv/bin/python scripts/tct-print/build.py usn ijn   # add rn km ... when those sheets arrive
python3 -m unittest scripts/tct-print/test_tctprint.py
```

Output: `config.OUT` (default `/Users/max/MOZUMA/CARD-GAME/print/2026-12-10b/`, override with `TCT_PRINT_OUT=...`). Progress prints one line per card; every Chrome/Ghostscript call has a timeout (`config.CHROME_TIMEOUT_S`, `GS_TIMEOUT_S`), a failing card is logged in `report.json` under `errors` and the run continues; `report.json` also records seconds per font option.
- `<font>/pdf/<NAVY>-<nn>-<ship>.pdf`: one card front, CMYK PDF/X-4, FOGRA39 output intent, live embedded text, 69 x 94 mm media, TrimBox 63 x 88 mm, BleedBox = media (3 mm bleed)
- `<font>/webp/*.webp`: screen card for the web game (744 x 1039, trim size), same HTML source
- `contact-sheet-<font>.pdf`: all cards, the "awaiting Drach" list, and the CMYK colour check
- `report.json`: render checks, colour shifts, sheet issues

All choices (fonts, profile, sizes, colours checked) live in `config.py`. Every run renders each font option, so Max and Jo can compare Futura PT with the free Barlow Condensed until the licence decision.

## Print spec notes
- Card 63 x 88 mm, 3 mm bleed, **3 mm rounded corners cut by the printer's die (not drawn in the file)**.
- Text is kept 3 mm inside trim (checked per card; a card that breaks it fails the build).
- Profile: FOGRA39 until the printer names theirs; change `config.ICC` and re-run.
- Not sent to a printer until the Futura PT licence is cleared, or the Barlow Condensed set is chosen. DIN Condensed is not used.
- Bleed: the battery band (weapon panels, red MAIN panel, panel borders) runs 3 mm past trim on both sides. No bottom faction strip (it would show 1 mm or not at all after a 1 mm cut drift); the faction colour is on the name rule, cost box, faction tag and ability box.
- Ships with 0 copies are not printed and get no set number; they are listed as "awaiting Drach". Set numbers count printed cards only.
- Class line comes from `tctprint.CLASS` (by ship name), not the game's HP guess. A ship missing from that table falls back to the HP guess and is listed as an issue.
