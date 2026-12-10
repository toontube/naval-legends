# The ONE place for print choices: fonts, colour profile, sizes, output folder.
# Max has not decided Futura PT (licence) vs a free font, so every run renders each option in FONT_OPTIONS.
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SET01 = '/Users/max/MOZUMA/CARD-GAME/set-01'
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
OUT = os.environ.get('TCT_PRINT_OUT', '/Users/max/MOZUMA/CARD-GAME/print/2026-12-10b')   # per run: OUT/<font option>/{pdf,webp,png}, contact sheets in OUT

# Display face = every word on the ship card. Weights used by the template: 500, 700, 800 (italic for cost and name).
FONT_OPTIONS = {
    'futura': {
        'label': 'Futura PT Condensed (ParaType, commercial)',
        'licence': 'NOT CLEARED for print: needs a ParaType licence that covers printed products',
        'faces': [(800, 'normal', f'{SET01}/template/fonts/FuturaPTCond-ExtraBold.ttf'),
                  (700, 'normal', f'{SET01}/template/fonts/FuturaPTCond-Bold.ttf'),
                  (500, 'normal', f'{SET01}/template/fonts/FuturaPTCond-Medium.ttf')],
    },
    # Free condensed comparison (Jo 2026-12-10: Jost dropped, a wide geometric face breaks this condensed template).
    'barlow': {
        'label': 'Barlow Condensed (OFL, free condensed sans)',
        'licence': 'SIL Open Font License: free for print, fonts may be embedded',
        'faces': [(w, st, f'{HERE}/fonts/BarlowCondensed-{n}{"Italic" if st == "italic" else ""}.ttf')
                  for w, n in ((800, 'ExtraBold'), (700, 'Bold'), (500, 'Medium')) for st in ('normal', 'italic')],
    },
}
# Small label face (set number, copies mark). Replaces the macOS DIN Condensed, whose Apple licence does not cover print.
LABEL_FONT = {'label': 'Barlow Condensed (OFL)', 'faces': [(600, 'normal', f'{HERE}/fonts/BarlowCondensed-SemiBold.ttf'),
                                                          (700, 'normal', f'{HERE}/fonts/BarlowCondensed-Bold.ttf')]}

# Physical card. Canvas is 816 x 1111 px = 69 x 94 mm (trim 63 x 88 + 3 mm bleed). Corners are cut by the printer's die:
# 3 mm radius, stated in the spec, not drawn in the file.
TRIM_MM = (63, 88)
BLEED_MM = 3
CORNER_RADIUS_MM = 3

# CMYK conversion. Printer not chosen yet, so FOGRA39 (coated offset, Europe) per Jo; swap when the quote names a profile.
ICC = {
    'name': 'Coated FOGRA39 (ICC registry, Coated_Fogra39L_VIGC_300)',
    'condition': 'FOGRA39',
    'path': '/Users/max/MOZUMA/CARD-GAME/print/icc/Coated_Fogra39L_VIGC_300.icc',
    'url': 'https://www.color.org/registry/profiles/Coated_Fogra39L_VIGC_300.icc',
}
DELTA_E_FLAG = 10   # CIE76 dE of an sRGB colour after a round trip through the CMYK profile; above this it visibly shifts

# Named card colours checked for CMYK shift (Jo: "that bright red goes dull in CMYK").
SWATCHES = {
    'cost red (--red)': '#d4232c',
    'stat label red, print': '#f2857a',
    'Allied blue (faction)': '#5b8db8',
    'Axis brown (faction)': '#9c5a32',
    'panel dark (--ink)': '#0e141c',
    'value off-white': '#eef2f5',
}

# Hang guards: Chrome and Ghostscript calls are killed after these many seconds; a card that fails is logged and skipped.
CHROME_TIMEOUT_S = 60
GS_TIMEOUT_S = 90
