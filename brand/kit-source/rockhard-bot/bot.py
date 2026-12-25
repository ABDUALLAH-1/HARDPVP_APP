"""RockHard Bot: the H in a few flat stones. Four greys and one blue, no gradients.
Writes svg/, all.html and ids.json to the folder it runs in; shots.cjs then makes the PNGs."""
import sys,json,os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import numpy as np, icons2, icons
from geo import text, poly
from shapely.geometry import *; from shapely.ops import unary_union, split; import shapely.affinity as A
def ring(g): c=list(g.exterior.coords)[:-1]; return c if g.exterior.is_ccw else c[::-1]
def d(p): return 'M'+'L'.join(f'{x:.2f} {y:.2f}' for x,y in p)+'Z'
def gd(g): return ''.join(d(list(r.coords)[:-1]) for p in(g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' for r in[p.exterior,*p.interiors])
def polys(g): return [p for p in(g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' and p.area>.5]
def path(dd,f,x=''): return f'<path d="{dd}" fill="{f}" {x}/>'
def word(s,h,x,y,font='black-wide-italic',track=0):
    g=A.scale(text(s,font,100,track),1,-1,origin=(0,0)); x0,y0,x1,y1=g.bounds; k=h/(y1-y0); g=A.scale(g,k,k,origin=(0,0)); x0,y0,x1,y1=g.bounds; return A.translate(g,x-x0,y-y0)
def wsvg(inside,box_='0 0 160 160',x=''): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box_}" {x}>{inside}</svg>'
BLUE='#2F8FFF'; INK='#07090C'; BG='#0D1014'; BOTTXT='#E9F1F6'
#        light      face A     face B     shade      crack
STONE=['#C3CED8','#7E8C99','#6E7B88','#434E59',BLUE]
TINT={'rock':STONE,'hype':['#FFE9A3','#F2B72E','#DDA01C','#99660B','#FFFFFF'],'nice':['#A8F0C8','#35B877','#2AA367','#166640','#FFFFFF'],'rage':['#FFB3AC','#E2424A','#CC333D','#841722','#FFFFFF'],'hmm':['#DCC4FF','#9565E6','#8353D4','#4D2B8C','#FFFFFF'],'sleep':['#66717C','#3E4751','#363E47','#20262C','#14181D']}
K=148/1466; U_=lambda x,y:(6+(x-17)*K,80+(y-699)*K)
H1=Polygon([U_(*p) for p in[(639,1143),(762,887),(557,887),(432,1143),(17,1143),(444,255),(862,255),(737,517),(848,708),(1067,255),(1483,255),(1056,1143)]])
CUT=[[(150,520),(430,600),(560,500),(737,517),(800,440)],[(737,517),(585,887)],[(848,708),(1010,640),(1130,700),(1500,640)],[(650,960),(880,930),(960,850),(1300,930)]]
def cut(g,lines,gap):
    ps=[g]
    for l in lines: ps=[q for p in ps for q in polys(split(p,LineString(l)))]
    return [q for p in ps for q in polys(p.buffer(-gap/2,join_style=2,mitre_limit=4))]
def ext(l):
    """Cuts reach a little past the edge so the split is clean."""
    f=lambda a,b:(a[0]+(a[0]-b[0])*.03,a[1]+(a[1]-b[1])*.03); return [f(l[0],l[1])]+l[1:-1]+[f(l[-1],l[-2])]
def inset(c,b):
    n=len(c); o=[]
    for i in range(n):
        p,q,r=(np.array(c[k%n],float) for k in(i-1,i,i+1)); u=(q-p)/np.hypot(*(q-p)); v=(r-q)/np.hypot(*(r-q)); m=np.array([-u[1]-v[1],u[0]+v[0]]); k=1+u@v; o.append(tuple(q+m*b/max(k,.45)))
    return o
def flat(parts,b,T,pad,edge=INK):
    """Flat stones: one light side, one shaded side, one face."""
    core=unary_union([p.buffer(2.6,join_style=2,mitre_limit=2) for p in parts]).buffer(-1.2,join_style=2); s=(path(gd(core.buffer(pad,join_style=2,mitre_limit=2)),edge) if edge else '')+path(gd(core),T[4])
    for j,p in enumerate(parts):
        s+=path(gd(p),T[1+j%2]); c=ring(p.simplify(.3)); k=inset(c,b); side={0:[],3:[]}
        for i in range(len(c)):
            a,e=np.array(c[i]),np.array(c[(i+1)%len(c)]); v=(e-a)/np.hypot(*(e-a)); lit=np.array([v[1],-v[0]])@np.array([-.5,-.866])
            if abs(lit)>.3: side[0 if lit>0 else 3].append(Polygon([c[i],c[(i+1)%len(c)],k[(i+1)%len(c)],k[i]]).buffer(0).intersection(p))
        for t,q in side.items():
            if q: s+=path(gd(unary_union(q)),T[t])
    return s
HP=cut(H1,[ext([U_(*p) for p in l]) for l in CUT],3.0)
def h(t='rock',edge=INK): return flat(HP,3.4,TINT[t],2.6,edge)
def oneink(c): return path(gd(unary_union(HP)),c)
def name(uid=''):
    """ROCK in the same stone, HARD in solid blue, BOT on a plain tag."""
    r=word('ROCK',100,0,0); w=word('HARD',100,r.bounds[2]+16,0); ps=[]
    for i,(p,ls) in enumerate(zip(sorted(polys(r),key=lambda q:q.bounds[0]),([(-.1,.62,.55,.45,1.1,.6)],[(-.1,.35,.5,.42,1.1,.3),(-.1,.75,.5,.62,1.1,.7)],[(-.1,.4,.4,.5,1.1,.42)],[(-.1,.55,.5,.5,1.1,.35)]))):
        x0,y0,x1,y1=p.bounds; ps+=cut(p.simplify(1),[[(x0+a*(x1-x0),y0+b*(y1-y0)) for a,b in zip(l[::2],l[1::2])] for l in ls],3)
    s=flat(ps,3.2,STONE,2)+path(gd(w.buffer(2.4,join_style=2)),INK)+path(gd(w),BLUE)
    b=word('BOT',27,0,0); bw=b.bounds[2]; X=w.bounds[2]-bw-42; t=Polygon([(X+20,117),(X+bw+42,117),(X+bw+20,163),(X-2,163)]); return s+path(gd(t),BOTTXT)+path(gd(A.translate(b,X+20,126.5)),INK),w.bounds[2],163
CMD='match:swords queue:queue win:trophy rankup:levelup kill:skull ranks:ranks map:map yes:check no:cross warn:alert ban:gavel mute:mute ticket:ticket lock:lock link:link ping:bell gear:gear info:info'.split()
CHIP=Polygon([(30,5),(128,3),(156,30),(157,126),(132,156),(32,157),(4,132),(3,32)])
COL=dict(yes='#35C77F',no='#F0474F',ban='#F0474F',mute='#F0474F',win='#FFC23D',rankup='#FFC23D',warn='#FFC23D')
def emoji(n,k):
    s=flat([CHIP],9,['#C3CED8','#7E8C99','#6E7B88','#434E59',INK],1,None); s+=path(gd(CHIP.buffer(-13,join_style=2)),BG)
    g=icons.get(k,1); x0,y0,x1,y1=g.bounds; z=94/max(x1-x0,y1-y0); g=A.translate(A.scale(g,z,-z,origin=((x0+x1)/2,(y0+y1)/2)),80-(x0+x1)/2,80-(y0+y1)/2); return s+path(gd(g),COL.get(n,BLUE))
E=[];J=[]
def el(i,w,hh,inside,css=''): E.append(f'<div id="{i}" style="position:relative;overflow:hidden;width:{w}px;height:{hh}px;{css}">{inside}</div>'); J.append(i)
def at(s,vb,x,y,w,q=''): return wsvg(s,vb,f'style="position:absolute;overflow:visible;left:{x}px;top:{y}px;width:{w}px;{q}"')
if __name__=='__main__':
    os.makedirs('svg',exist_ok=True); n,w,hh=name(); VB='0 28 160 104'; NB=f'-5 -5 {w+10:.1f} {hh+10:.1f}'
    for f,s,v in(('rockhard-logo',h(),VB),('rockhard-logo-white',oneink('#FFFFFF'),VB),('rockhard-logo-black',oneink('#000000'),VB),('rockhard-name',n,NB)): open(f'svg/{f}.svg','w').write(wsvg(s,v))
    el('rockhard-avatar',1024,1024,at(h(edge=None),'0 0 160 160',92,92,840),f'background:{BG}')
    for a,s in(('logo',h()),('logo-white',oneink('#fff')),('logo-black',oneink('#000'))): el('rockhard-'+a,2048,1332,wsvg(s,VB,'style="width:100%"'))
    el('rockhard-name',2400,round(2400*(hh+10)/(w+10)),wsvg(n,NB,'style="width:100%"'))
    # the H again, huge and quiet, cropped by the right edge
    dark=['#232A32','#191E25','#161B21','#101419','#1B4F8C']
    el('rockhard-banner',1360,480,at(flat(HP,2.2,dark,0,None),'0 0 160 160',690,-190,860)+at(n,NB,84,92,700),f'background:{BG}')
    for t in TINT: el('rh_'+t,160,160,wsvg(h(t),x='width="160" height="160"'))
    for c in CMD: a,k=c.split(':'); el('rh_'+a,160,160,wsvg(emoji(a,k),x='width="160" height="160"'))
    open('all.html','w').write('<body style="margin:0;background:transparent">'+''.join(E)); json.dump(J,open('ids.json','w'))
