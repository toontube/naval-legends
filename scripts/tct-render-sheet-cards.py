# Card fronts for ships on Drach's faction sheets, in the locked set-01 style (variant C: template/card6 + steel s300),
# the same pipeline as CARD-GAME/set-01/tools/variants_c.py renders the 8 printed ships with.
# Usage (CARD-GAME venv, Chrome installed):
#   /Users/max/MOZUMA/CARD-GAME/set-01/.venv/bin/python scripts/tct-render-sheet-cards.py <cards.json> <out-dir>
# cards.json comes from scripts/tct-card-data.ts. Writes <out-dir>/<id>.png (trim size). Exits 1 on any overflow or
# safe-zone failure, like variants_c.py. PROVISIONAL choices are marked below; the PR lists them.
import json,re,html,sys,os,types
from PIL import Image,ImageDraw,ImageFilter
R='/Users/max/MOZUMA/CARD-GAME/set-01'
_src=open(R+'/tools/render.py').read(); _src=_src[:_src.index("ships=json.load(open(R+'/cards/ships.json')); tpl=")]
RR=types.ModuleType('RR'); exec(_src,RR.__dict__)
src,outdir=sys.argv[1],sys.argv[2]; os.makedirs(outdir,exist_ok=True)
link='<link rel="stylesheet" href="steel.css"><style>:root{--steel:url("../textures/steel-dark-s300.png")}</style></head>'
tpl=open(RR.T+'/card6.html').read().replace('</head>',link,1)
FLAG={'us':'us','uk':'uk','de':'de','jp':'jp'}
KIND={'BB':'Battleship','CA':'Cruiser','DD':'Destroyer'}
NAVY={'usn':'US Navy','rn':'Royal Navy','km':'Kriegsmarine','rm':'Regia Marina','ijn':'Imperial Japanese Navy'}
# PROVISIONAL: no ship photos for the sheet ships yet. The photo window shows the steel plate with the navy's flag
# and a ship-type icon instead, so the card reads as "art to come", not as a wrong ship.
ICON={'BB':'battleship','CA':'battleship','DD':'destroyer'}
def placeholder(deck,kind):
    out=f'{R}/art/crop/sheet-{deck}-{kind}.png'
    if os.path.exists(out): return '../art/crop/'+os.path.basename(out)
    W,H=816,640; base=Image.open(R+'/textures/steel-dark-s300.png').convert('RGB').resize((816,1111)).crop((0,0,W,H))
    tint=Image.new('RGB',(W,H),'#16222e'); im=Image.blend(base,tint,0.55)
    fl=Image.open(f'{R}/icons/flag-{FLAG[deck]}.png').convert('RGBA'); fw=560; fl=fl.resize((fw,int(fl.height*fw/fl.width)))
    a=fl.split()[3].point(lambda v:int(v*0.16)); fl.putalpha(a); im.paste(fl,((W-fw)//2,(H-fl.height)//2-30),fl)
    ic=Image.open(f'{R}/icons/gemini/{ICON[kind]}.png').convert('RGBA'); iw=360; ic=ic.resize((iw,int(ic.height*iw/ic.width)))
    a=ic.split()[3].point(lambda v:int(v*0.55)); ic.putalpha(a); im.paste(ic,((W-iw)//2,(H-ic.height)//2+40),ic)
    im.save(out); return '../art/crop/'+os.path.basename(out)
RN={'U':'U','VL':'VL','L':'L','M':'M','S':'S'}
def gun(lab,icon,b,rng):
    if not b: return wcol(lab,icon,None,'None',none=True)
    cal=('%g' % b['calibre'])+'"'
    return wcol(lab,icon,RN.get(rng.strip().upper()),f"{b['guns']} x {cal}",'PEN '+b['pen'])
def wcol(lab,icon,rng,l1,l2='',none=False,sm=False):
    pp=''
    if rng: n=RR.RANGE_N[rng]; pp=''.join(f'<i class="{"on" if k<n else ""}"></i>' for k in range(6))+f'<span>{n}</span>'
    tall='tall' if icon=='torpedo' else ''
    return (f'<div class="wc"><div class="wl"><span>{lab}</span><img class="{tall}" src="../icons/bold/{icon}.png"></div><div class="pp">{pp}</div>'
            f'<div class="wv {"none" if none else ""}"><div class="l1">{l1}</div><div class="l2 {"sm" if sm else ""}">{l2}</div></div></div>')
def torp(t):
    t=t.strip()
    if not t: return wcol('TORPEDO','torpedo',None,'None',none=True)
    n=sum(int(x) for x in re.findall(r'\d+',t))
    return wcol('TORPEDO','torpedo',None,f'{n} tubes',t.replace(' ',''),sm=True)
# Ability chip = the ability's name on the sheet (text before " - "). PROVISIONAL icon per engine ability kind.
AICON={'flood-tanks':'main-battery','fire-everything':'main-battery','main-bonus':'admiral','torpedo-dodge':'torpedo','luck-vampire':'health',
       'fast-torpedoes':'torpedo','torpedo-armour':'torpedo','born-survivor':'health','reload':'torpedo'}
def chips(d):
    t=d['sheet']['ability'].strip()
    if not t: return ''
    name=t.split(' - ')[0].strip()
    icon=AICON.get(d['abilities'][0]['kind'],'admiral') if d['abilities'] else 'admiral'
    return f'<div class="chip"><img src="../icons/bold/{icon}.png"><span>{html.escape(name.upper())}</span></div>'
cards=json.load(open(src)); bad=0
for d in cards:
    tds=d['sheet']['tds'] if d['sheet']['tds'] not in ('','-') else 'None'
    ac=RR.RANGE_N.get(d['sheet']['ac'].strip().upper(),'-')
    ps=gun('MAIN','main-battery',d['main'],d['sheet']['mainRange'])+gun('SECONDARY','secondary-battery',d['sec'],d['sheet']['secRange'])+torp(d['sheet']['torp'])
    # PROVISIONAL class line: the sheets give no class or refit year, so the line names the ship type and navy.
    h=RR.fill(tpl,dict(variant='C',faccol=RR.FACCOL[d['fac']],art=placeholder(d['deck'],d['kind']),cost=('%g' % d['cost']),name=html.escape(d['name'].upper()),namecls='',
      flag=f'../icons/flag-{FLAG[d["deck"]]}.svg',hp=d['hp'],cls=KIND[d['kind']],fit=NAVY.get(d['navy'],d['navy'].upper()),fac=d['fac'],panels=ps,chips=chips(d),
      spd=d['spd'],arm=d['arm'],aa=d['sheet']['aa'] or '-',tds=tds,tdscls='none' if tds=='None' else '',ac=ac))
    out=f'{outdir}/{d["id"]}-bleed.png'; dom=RR.chrome(h,'F'+d['id'],out=out)
    os.remove(out)  # keep the trim-size PNG only; the site uses trimmed renders like the printed set
    m=re.search(r'data-v6="([^"]*)"',dom or ''); res=json.loads(html.unescape(m.group(1))) if m else {'fails':['nocheck']}
    sz=re.search(r'data-safe="([^"]*)"',dom or ''); safe=json.loads(html.unescape(sz.group(1))) if sz else ['nocheck']
    fails=res['fails']+['safe:'+x for x in safe]
    if fails: print(d['id'],fails); bad+=1
print(len(cards),'cards,',bad,'with overflow or safe-zone fails'); sys.exit(1 if bad else 0)
