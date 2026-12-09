# Card fronts for the special cards the game plays (wired ones from src/lib/tct/specials.ts), in the locked set-01
# special style (template/special6, steel s300), the same as CARD-GAME/set-01/tools/specials_c.py.
# Usage: /Users/max/MOZUMA/CARD-GAME/set-01/.venv/bin/python scripts/tct-render-specials.py <cards.specials.json> <out-dir>
# Writes <out-dir>/<id>.png (trim size). Exits 1 on any overflow or safe-zone failure.
import json,re,html,sys,os,types
R='/Users/max/MOZUMA/CARD-GAME/set-01'
_src=open(R+'/tools/specials_c.py').read()
# Reuse the nation colours, icons and template setup; stop before its own card loop.
_src=_src[:_src.index("data=json.load(open(R+'/../rules/special-cards.json'))")]
S=types.ModuleType('S'); exec(_src,S.__dict__)
src,outdir=sys.argv[1],sys.argv[2]; os.makedirs(outdir,exist_ok=True); bad=0
for d in json.load(open(src)):
    n1,n2,b,bc,lab=S.NAT[d['nation']]
    h=S.RR.fill(S.tpl,dict(hcls='de' if d['nation']=='Germany' else '',nat=n1,nat2=n2,badge=b,bcls=bc,nation=lab,icon=S.ICON[d['name']],
      name=html.escape(d['name'].upper()),text=html.escape(d['text'])))
    out=f"{outdir}/{d['id']}-bleed.png"; dom=S.RR.chrome(h,'S'+d['id'],out=out); os.remove(out)
    m=re.search(r'data-v6="([^"]*)"',dom or ''); res=json.loads(html.unescape(m.group(1))) if m else {'fails':['nocheck']}
    sz=re.search(r'data-safe="([^"]*)"',dom or ''); safe=json.loads(html.unescape(sz.group(1))) if sz else ['nocheck']
    fails=res['fails']+['safe:'+x for x in safe]
    if fails: print(d['id'],fails); bad+=1
print('special cards with fails:',bad); sys.exit(1 if bad else 0)
