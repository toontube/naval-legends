# Pure card-face rules for the print pipeline (no I/O). Tested in test_tctprint.py.
import re
from collections import Counter

FRACTIONS = {0: '', 0.25: '¼', 0.5: '½', 0.75: '¾'}


def cost_parts(cost):
    """9.5 -> ('9', '½'): integer printed large, quarter fraction small and raised (Jo #9)."""
    whole = int(cost)
    frac = round(cost - whole, 4)
    if frac not in FRACTIONS:
        raise ValueError(f'cost {cost} is not a whole or quarter number')
    return str(whole), FRACTIONS[frac]


def split_name(name):
    """'Mogami (H)' -> ('Mogami', '(H)'): the suffix is set smaller on the same baseline."""
    m = re.match(r'^(.*?)\s*(\([^)]*\))$', name.strip())
    return (m.group(1), m.group(2)) if m else (name.strip(), '')


def torpedo(text):
    """'4P, 4C, 4S' -> (12, '4P · 4C · 4S'): total tubes large, P/C/S split small. None when the ship has no torpedoes."""
    parts = re.findall(r'\d+\s*[PCS]', text or '')
    if not parts:
        return None
    parts = [p.replace(' ', '') for p in parts]
    return sum(int(p[:-1]) for p in parts), ' · '.join(parts)


RELOAD = re.compile(r'\breload', re.I)


def has_reload(ability):
    return bool(RELOAD.search(ability or ''))


def rules_text(ability):
    """Ability column -> (name, body) for the rules box, or None. A bare 'Can Reload Torps' is shown as the
    reload icon in the torpedo cell, so it gets no box (Jo: box only on ships with a special ability)."""
    t = (ability or '').strip()
    if not t or re.fullmatch(r'can reload( \d+)? torps?( per side)?', t, re.I):
        return None
    name, sep, body = t.partition(' - ')
    return (name.strip(), body.strip()) if sep else ('', t)


def set_codes(ships):
    """Card number per navy in sheet order, e.g. USN-07/30 (Jo #16)."""
    total = Counter(s['navy'] for s in ships)
    seen = Counter()
    out = []
    for s in ships:
        seen[s['navy']] += 1
        out.append(f"{s['navy'].upper()}-{seen[s['navy']]:02d}/{total[s['navy']]:02d}")
    return out


# Known sheet errors from Jo's review (2026-12-09) that no generic rule can spot. Not fixed here: Drach owns the sheet.
KNOWN = {
    'Hatsuhara': 'name: should be Hatsuharu (Hatsuharu class)',
}


def drach_issues(ships):
    """Sheet problems to list as 'awaiting Drach' on the contact sheet. Returns [(ship name, issue)]."""
    out = []
    names = Counter(s['name'] for s in ships)
    for s in ships:
        x = s.get('extra', {})
        n = s['name']
        if n in KNOWN:
            out.append((n, KNOWN[n]))
        if names[n] > 1:
            out.append((n, f'name appears {names[n]} times on the sheet: cards need distinct names'))
        for col in ('Main Battery', 'Secondary Battery'):
            spec = x.get(col + ' #2', '')
            if x.get(col, '').strip() and not spec.strip():
                out.append((n, f'{col.lower()}: range class {x[col]} but no gun count'))
            m = re.match(r'\s*\d+\s*\*\s*([\d.]+)\s*(")?', spec)
            if m and not m.group(2):
                out.append((n, f'{col.lower()} "{spec}": missing inch mark'))
            if col == 'Secondary Battery' and m and float(m.group(1)) <= 3:
                out.append((n, f'secondary "{spec}": 3" guns were AA; confirm secondary battery and fit year'))
    return out
