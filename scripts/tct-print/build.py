# Print files for every ship card on Drach's faction sheets, re-runnable after his balance pass and for new navies.
#   /Users/max/MOZUMA/CARD-GAME/set-01/.venv/bin/python scripts/tct-print/build.py [navy ...]     (default: usn ijn)
# Source of truth: src/data/cards/factions/<navy>.json, imported from Drach's xlsx by `npm run tct:import` (or
# scripts/tct-import-faction.ts). Each font option in config.FONT_OPTIONS gets, per card:
#   pdf/<code>-<slug>.pdf   CMYK PDF/X-4, 69 x 94 mm (63 x 88 + 3 mm bleed), live embedded text, TrimBox/BleedBox set
#   webp/<code>-<slug>.webp screen image for the web game, same HTML source, trimmed 744 x 1039
# plus contact-sheet-<font>.pdf in config.OUT. Exits 1 if any card overflows its template or leaves the safe zone.
import html, json, time, traceback, os, re, shutil, subprocess, sys, tempfile, unicodedata, urllib.parse
from PIL import Image, ImageCms
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config as C
from tctprint import cost_parts, split_name, torpedo, has_reload, rules_text, set_codes, drach_issues, lab_delta_e, ship_class, hp_class, print_set

REPO = os.path.abspath(os.path.join(C.HERE, '..', '..'))
RANGE_N = {'U': 6, 'VL': 5, 'L': 4, 'M': 3, 'S': 2}
ART_KIND = {'Battleship': 'BB', 'Cruiser': 'CA', 'Destroyer': 'DD'}   # placeholder silhouette per class
NAVY = {'usn': 'US Navy', 'rn': 'Royal Navy', 'km': 'Kriegsmarine', 'rm': 'Regia Marina', 'ijn': 'Imperial Japanese Navy'}
FACCOL = {'Allied': '#5b8db8', 'Axis': '#9c5a32'}
FLAG = {'us': 'us', 'uk': 'uk', 'de': 'de', 'jp': 'jp', 'it': 'it'}
RELOAD_SVG = ('<svg viewBox="0 0 24 24" aria-label="can reload"><path d="M12 4a8 8 0 1 0 7.75 10h-2.1A6 6 0 1 1 12 6a5.96 5.96 0 0 1 4.2 1.8L13 11h7V4l-2.35 2.35A7.96 7.96 0 0 0 12 4z"/></svg>')
TPL = open(os.path.join(C.HERE, 'card-print.html')).read()
SAFE = open(os.path.join(C.HERE, 'safe-zone.js')).read()


def fill(t, d):
    for k, v in d.items():
        t = t.replace('{{' + k + '}}', str(v))
    return t


def font_css(opt):
    url = lambda p: 'file://' + urllib.parse.quote(p)
    faces = [('Cond', w, s, p) for w, s, p in C.FONT_OPTIONS[opt]['faces']] + [('Label', w, s, p) for w, s, p in C.LABEL_FONT['faces']]
    return ''.join(f'@font-face{{font-family:{f};src:url("{url(p)}");font-weight:{w};font-style:{s}}}' for f, w, s, p in faces)


def wcol(lab, icon, rng, l1, l2='', none=False, sm=False):
    pp = ''
    if rng in RANGE_N:
        n = RANGE_N[rng]
        pp = ''.join(f'<i class="{"on" if k < n else ""}"></i>' for k in range(6)) + f'<span>{n}</span>'
    tall = 'tall' if icon == 'torpedo' else ''
    return (f'<div class="wc"><div class="wl"><span>{lab}</span><img class="{tall}" src="../icons/bold/{icon}.png"></div><div class="pp">{pp}</div>'
            f'<div class="wv {"none" if none else ""}"><div class="l1">{l1}</div><div class="l2 {"sm" if sm else ""}">{l2}</div></div></div>')


def gun(lab, icon, b, rng):
    if not b:
        return wcol(lab, icon, None, 'None', none=True)
    return wcol(lab, icon, rng.strip().upper(), f"{b['guns']} x {b['calibre']:g}\"", 'PEN ' + b['pen'])


def torp_cell(text, ability):
    t = torpedo(text)
    if not t:
        return wcol('TORPEDO', 'torpedo', None, 'None', none=True)
    icon = RELOAD_SVG if has_reload(ability) else ''
    return wcol('TORPEDO', 'torpedo', None, f'{t[0]} tubes{icon}', t[1], sm=True)


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def card_html(d, ship, code, opt):
    ab = d['sheet']['ability']
    whole, frac = cost_parts(d['cost'])
    base, sfx = split_name(d['name'])
    rt = rules_text(ab)
    rules = ''
    if rt:
        name, body = rt
        rules = '<div class="rules">' + (f'<b>{html.escape(name)}.</b> ' if name else '') + html.escape(body) + '</div>'
    tds = d['sheet']['tds'] if d['sheet']['tds'] not in ('', '-') else 'None'
    cls = ship_class(ship['name'], ship['hp'])[0]
    panels = (gun('MAIN', 'main-battery', d['main'], d['sheet']['mainRange']) +
              gun('SECONDARY', 'secondary-battery', d['sec'], d['sheet']['secRange']) + torp_cell(d['sheet']['torp'], ab))
    return fill(TPL, dict(
        fontcss=font_css(opt), faccol=FACCOL[d['fac']], art=f"../art/crop/sheet-{d['deck']}-{ART_KIND[cls]}.png",
        cost=whole, frac=f'<span class="fr">{frac}</span>' if frac else '',
        name=html.escape(base.upper()) + (f'<span class="sfx">{html.escape(sfx.upper())}</span>' if sfx else ''),
        flag=f"../icons/flag-{FLAG[d['deck']]}.svg", hp=d['hp'], cls=cls, fit=NAVY.get(d['navy'], d['navy'].upper()),
        fac=d['fac'], panels=panels, rules=rules, spd=d['spd'], arm=d['arm'], aa=d['sheet']['aa'] or '-', tds=tds,
        tdscls='none' if tds == 'None' else '', ac=RANGE_N.get(d['sheet']['ac'].strip().upper(), '-'),
        code=code, copies=f"x{ship['copies']}")).replace('</body>', SAFE + '</body>')


def chrome(args, page):
    # Own throwaway profile per call (a shared/default profile can block on a lock) and a hard timeout so nothing hangs.
    prof = tempfile.mkdtemp(prefix='tct-chrome-')
    base = [C.CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
            f'--user-data-dir={prof}', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
            '--force-device-scale-factor=1', '--window-size=816,1111', '--virtual-time-budget=4000']
    try:
        return subprocess.run(base + args + ['file://' + page], capture_output=True, text=True, check=True,
                              timeout=C.CHROME_TIMEOUT_S).stdout
    finally:
        shutil.rmtree(prof, ignore_errors=True)


def data_attr(dom, name):
    m = re.search(rf'data-{name}="([^"]*)"', dom or '')
    return json.loads(html.unescape(m.group(1))) if m else None


def to_pdfx(rgb_pdf, out_pdf):
    """RGB PDF from Chrome -> CMYK PDF/X-4 with the output intent profile. Text stays text (pdfwrite keeps fonts)."""
    w, h = [(t + 2 * C.BLEED_MM) * 72 / 25.4 for t in C.TRIM_MM]
    b = C.BLEED_MM * 72 / 25.4
    # Chrome rounds the page to whole CSS px and may add blank overflow pages: keep page 1, pin the media to the exact
    # bleed size, and let pdfwrite write TrimBox/BleedBox from the PDF/X offsets.
    params = (f'<< /EndPage {{exch pop 2 lt {{[/TrimBox [{b:.3f} {b:.3f} {w-b:.3f} {h-b:.3f}] /BleedBox [0 0 {w:.3f} {h:.3f}] /PAGE pdfmark true}}'
              '{false} ifelse} bind >> setpagedevice')
    subprocess.run(['gs', '-q', '-dBATCH', '-dNOPAUSE', '-dSAFER', f'--permit-file-read={C.ICC["path"]}', '-sDEVICE=pdfwrite',
                    '-dPDFX=4', '-dCompatibilityLevel=1.6', '-dFirstPage=1', '-dLastPage=1',
                    f'-dDEVICEWIDTHPOINTS={w:.3f}', f'-dDEVICEHEIGHTPOINTS={h:.3f}', '-dFIXEDMEDIA',
                    '-sColorConversionStrategy=CMYK', '-sProcessColorModel=DeviceCMYK', f'-sOutputICCProfile={C.ICC["path"]}',
                    '-dRenderIntent=1', '-dEmbedAllFonts=true', '-dSubsetFonts=true', '-dDownsampleColorImages=false',
                    f'-sOutputFile={out_pdf}', '-c', params, '-f', rgb_pdf], capture_output=True, timeout=C.GS_TIMEOUT_S)
    if not os.path.exists(out_pdf):
        raise RuntimeError('ghostscript wrote no PDF for ' + rgb_pdf)


def ensure_icc():
    if not os.path.exists(C.ICC['path']):
        os.makedirs(os.path.dirname(C.ICC['path']), exist_ok=True)
        subprocess.run(['curl', '-sSfL', '-o', C.ICC['path'], C.ICC['url']], check=True)


def transforms():
    srgb = ImageCms.createProfile('sRGB')
    cmyk = ImageCms.getOpenProfile(C.ICC['path'])
    lab = ImageCms.createProfile('LAB')
    return (ImageCms.buildTransform(srgb, cmyk, 'RGB', 'CMYK', renderingIntent=1),
            ImageCms.buildTransform(cmyk, srgb, 'CMYK', 'RGB', renderingIntent=1),
            ImageCms.buildTransform(srgb, lab, 'RGB', 'LAB'))


def delta_e(img, tf):
    """Per-pixel CIE76 dE between an sRGB image and itself after a trip through the CMYK profile."""
    fwd, back, lab = tf
    rt = ImageCms.applyTransform(ImageCms.applyTransform(img, fwd), back)
    a, b = ImageCms.applyTransform(img, lab), ImageCms.applyTransform(rt, lab)
    return [lab_delta_e(p, q) for p, q in zip(a.getdata(), b.getdata())]


def swatch_report(tf):
    rows = []
    for name, hexc in C.SWATCHES.items():
        rgb = tuple(int(hexc[i:i + 2], 16) for i in (1, 3, 5))
        im = Image.new('RGB', (1, 1), rgb)
        de = delta_e(im, tf)[0]
        back = ImageCms.applyTransform(ImageCms.applyTransform(im, tf[0]), tf[1]).getpixel((0, 0))
        cmyk = ImageCms.applyTransform(im, tf[0]).getpixel((0, 0))
        rows.append(dict(name=name, rgb=hexc, printed='#%02x%02x%02x' % back, cmyk=[round(v / 2.55) for v in cmyk],
                         dE=round(de, 1), flag=de > C.DELTA_E_FLAG))
    return rows


def load(navies):
    tmp = tempfile.mkdtemp()
    subprocess.run(['node', 'scripts/tct-card-data.ts', f'{tmp}/cards.json', *navies], cwd=REPO, check=True, capture_output=True)
    defs = json.load(open(f'{tmp}/cards.json'))
    shutil.rmtree(tmp)
    cards, ships = [], []
    for n in navies:   # sheet order within each navy, navies in the order asked
        sheet = json.load(open(f'{REPO}/src/data/cards/factions/{n}.json'))['ships']
        mine = [d for d in defs if d['navy'] == n]
        assert len(mine) == len(sheet), n
        cards += mine
        ships += sheet
    return cards, ships


def contact_sheet(opt, rows, issues, swatches, out_pdf, work):
    tiles = ''.join(
        f'<figure><img src="file://{r["png"]}"><figcaption>{r["code"]} {html.escape(r["name"])} · x{r["copies"]}'
        + (f' <b>{html.escape(", ".join(r["fails"]))}</b>' if r['fails'] else '') + '</figcaption></figure>' for r in rows)
    iss = ''.join(f'<tr><td>{html.escape(c)}</td><td>{html.escape(n)}</td><td>{html.escape(i)}</td></tr>' for c, n, i in issues)
    sw = ''.join(f'<tr><td>{s["name"]}</td><td><i style="background:{s["rgb"]}"></i>{s["rgb"]}</td><td><i style="background:{s["printed"]}"></i>{s["printed"]}</td>'
                 f'<td>{"/".join(map(str, s["cmyk"]))}</td><td>{s["dE"]}{" <b>SHIFTS</b>" if s["flag"] else ""}</td></tr>' for s in swatches)
    shift = sorted(rows, key=lambda r: -r['shift'])[:8]
    sh = ''.join(f'<tr><td>{r["code"]}</td><td>{html.escape(r["name"])}</td><td>{r["shift"]}%</td></tr>' for r in shift)
    o = C.FONT_OPTIONS[opt]
    doc = f'''<!doctype html><html><head><meta charset="utf-8"><style>{font_css(opt)}
@page{{size:420mm 297mm;margin:10mm}} body{{font-family:Label,sans-serif;color:#111;margin:0}}
h1{{font:700 22pt Cond;margin:0 0 2mm}} h2{{font:700 14pt Cond;margin:6mm 0 2mm}} p{{margin:1mm 0;font-size:10pt}}
.grid{{display:grid;grid-template-columns:repeat(10,1fr);gap:3mm}} figure{{margin:0;break-inside:avoid}}
figure img{{width:100%;border-radius:2.2mm;display:block}} figcaption{{font-size:8pt;margin-top:1mm}} figcaption b{{color:#c00}}
table{{border-collapse:collapse;font-size:10pt}} td{{border-bottom:1px solid #ccc;padding:1mm 3mm;vertical-align:top}}
td i{{display:inline-block;width:10mm;height:4mm;margin-right:2mm;vertical-align:middle;border:1px solid #999}}
.cols{{display:grid;grid-template-columns:1.3fr 1fr;gap:10mm;break-before:page}}</style></head><body>
<h1>Tin Cans &amp; Titans · ship cards · {html.escape(o["label"])}</h1>
<p>Font licence: {html.escape(o["licence"])}. Small labels: {C.LABEL_FONT["label"]} (replaces DIN Condensed). Rendered from Drach's sheets
({len(rows)} ships). Screen preview below is RGB; the print PDFs are CMYK {C.ICC["condition"]}. Card 63 x 88 mm, 3 mm bleed, 3 mm rounded corners (die, not drawn).
Placeholder art: no ship photos for the sheet ships yet.</p>
<div class="grid">{tiles}</div>
<div class="cols"><div><h2>Awaiting Drach (sheet data, not changed here)</h2><table>{iss}</table>
<p>Also for Drach: armour and firepower are letters on the USN sheet and numbers on the IJN sheet; cards print the game's letter scale for both until he picks one.</p></div>
<div><h2>CMYK colour check ({C.ICC["condition"]}, dE76 &gt; {C.DELTA_E_FLAG} flagged)</h2><table><tr><td></td><td>screen</td><td>print</td><td>C/M/Y/K %</td><td>dE</td></tr>{sw}</table>
<h2>Cards with most visible shift (pixels over dE {C.DELTA_E_FLAG})</h2><table>{sh}</table></div></div></body></html>'''
    page = f'{work}/contact-{opt}.html'
    open(page, 'w').write(doc)
    chrome(['--virtual-time-budget=15000', f'--print-to-pdf={out_pdf}', '--no-pdf-header-footer'], page)


def render_card(d, s, code, opt, name, out, work, tf):
    page = f'{work}/{name}.html'
    open(page, 'w').write(card_html(d, s, code, opt))
    dom = chrome(['--dump-dom'], page)
    res = data_attr(dom, 'v6') or {'fails': ['nocheck']}
    safe = data_attr(dom, 'safe')
    fails = res['fails'] + ['safe:' + x for x in (safe if safe is not None else ['nocheck'])]
    shot = f'{work}/{name}-bleed.png'
    chrome([f'--screenshot={shot}'], page)
    trim = Image.open(shot).convert('RGB').crop((36, 36, 780, 1075))
    png = f'{out}/png/{name}.png'
    trim.save(png, dpi=(300, 300))
    trim.save(f'{out}/webp/{name}.webp', quality=88, method=6)
    rgb_pdf = f'{work}/{name}-rgb.pdf'
    chrome([f'--print-to-pdf={rgb_pdf}', '--no-pdf-header-footer'], page)
    to_pdfx(rgb_pdf, f'{out}/pdf/{name}.pdf')
    de = delta_e(trim.resize((186, 260)), tf)
    shift = round(100 * sum(v > C.DELTA_E_FLAG for v in de) / len(de), 1)
    return dict(code=code, name=s['name'], copies=s['copies'], png=png, fails=fails, shift=shift, file=f'pdf/{name}.pdf')


def main():
    navies = sys.argv[1:] or ['usn', 'ijn']
    ensure_icc()
    tf = transforms()
    all_cards, all_ships = load(navies)
    keep, held = print_set(all_ships)
    held_ids = {id(s) for s in held}
    cards = [d for d, s in zip(all_cards, all_ships) if id(s) not in held_ids]
    ships = keep
    codes = set_codes(ships)   # numbered over the printed cards only
    code_of = {id(s): c for s, c in zip(ships, codes)}
    issues = [(code_of[id(s)], n, i) for s in ships for n, i in drach_issues([s])]
    for n, i in drach_issues(ships):   # cross-card issues (duplicate names)
        if 'appears' in i:
            issues += [(code_of[id(s)], n, i) for s in ships if s['name'] == n]
    issues += [('-', s['name'], f"{s['copies']} copies on the sheet: not printed and no set number; awaiting Drach (in the deck, with how many copies, or out)") for s in held]
    class_changes = []
    for s in ships:
        cls, note = ship_class(s['name'], s['hp'])
        if note:
            issues.append((code_of[id(s)], s['name'], note))
        if cls != hp_class(s['hp']):
            class_changes.append(dict(code=code_of[id(s)], name=s['name'], hp=s['hp'], was=hp_class(s['hp']), now=cls))
    issues = sorted(set(issues))
    swatches = swatch_report(tf)
    bad, errors, timing, t_all = 0, [], {}, time.time()
    report = {'icc': C.ICC['name'], 'swatches': swatches, 'issues': issues, 'held_back': [s['name'] for s in held],
              'class_changes': class_changes, 'fonts': {}}
    for opt in C.FONT_OPTIONS:
        out = f'{C.OUT}/{opt}'
        for sub in ('pdf', 'webp', 'png'):
            os.makedirs(f'{out}/{sub}', exist_ok=True)
        work = tempfile.mkdtemp()
        rows = []
        t_opt = time.time()
        for i, (d, s, code) in enumerate(zip(cards, ships, codes), 1):
            name = f'{code.split("/")[0]}-{slug(s["name"])}'
            t0 = time.time()
            try:
                row = render_card(d, s, code, opt, name, out, work, tf)
            except Exception as e:
                msg = f'{type(e).__name__}: {e}'.splitlines()[0][:200]
                errors.append(dict(font=opt, code=code, name=s['name'], error=msg))
                print(f'[{opt} {i}/{len(cards)}] {code} {s["name"]} ERROR {msg}', flush=True)
                continue
            rows.append(row)
            print(f'[{opt} {i}/{len(cards)}] {code} {s["name"]} {time.time()-t0:.1f}s' + (f' FAILS {row["fails"]}' if row['fails'] else ''), flush=True)
            if row['fails']:
                bad += 1
        timing[opt] = round(time.time() - t_opt, 1)
        try:
            contact_sheet(opt, rows, issues, swatches, f'{C.OUT}/contact-sheet-{opt}.pdf', work)
        except Exception as e:
            errors.append(dict(font=opt, code='contact-sheet', name='', error=f'{type(e).__name__}: {e}'[:200]))
            print(f'[{opt}] contact sheet ERROR {e}', flush=True)
        shutil.rmtree(work)
        report['fonts'][opt] = rows
        print(f'{opt}: {len(rows)} cards -> {out}')
    report.update(errors=errors, seconds=dict(timing, total=round(time.time() - t_all, 1)))
    json.dump(report, open(f'{C.OUT}/report.json', 'w'), indent=1, ensure_ascii=False)
    print(f'{bad} card renders with overflow or safe-zone fails; {len(errors)} render errors; '
          f'{len(issues)} sheet issues awaiting Drach; time {report["seconds"]}', flush=True)
    sys.exit(1 if bad or errors else 0)


if __name__ == '__main__':
    main()
