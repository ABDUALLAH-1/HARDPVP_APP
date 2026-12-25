"""Flat shapes for HARDPVP: the logo, type and the icon set. Everything is a shapely geometry, y up."""
import re, math, os
from shapely.geometry import Polygon, MultiPolygon, box, Point, LineString
from shapely.ops import unary_union
from shapely import affinity as A
from svgpathtools import parse_path
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
SL=0.481  # the logo's lean: x per y
BR=open(HERE+'../../packages/shared/src/brand.ts').read()

def poly(pts): return Polygon(pts).buffer(0)
def P(s):
    v=[float(x) for x in re.split(r'[ ,]+',s.strip())]; return poly(list(zip(v[::2],v[1::2])))
def from_loops(loops):
    """even-odd fill"""
    g=Polygon()
    for l in sorted(loops,key=lambda l:-abs(Polygon(l).area)):
        if len(l)>2: g=g.symmetric_difference(Polygon(l).buffer(0))
    return g
def svgpath(d,step=6):
    loops=[]
    for sub in parse_path(d).continuous_subpaths():
        pts=[]
        for seg in sub:
            n=1 if type(seg).__name__=='Line' or seg.length()<120 else step
            for i in range(n): z=seg.point(i/n); pts.append((z.real,z.imag))
        loops.append(pts)
    return from_loops(loops)

def fit(g,w=None,h=None,c=(0,0)):
    x0,y0,x1,y1=g.bounds; s=min([k for k in ((w/(x1-x0)) if w else None,(h/(y1-y0)) if h else None) if k])
    g=A.translate(g,-(x0+x1)/2,-(y0+y1)/2); g=A.scale(g,s,s,origin=(0,0)); return A.translate(g,*c)

def mark():
    p=[(639,1143),(762,887),(557,887),(432,1143),(17,1143),(444,255),(862,255),(737,517),(848,708),(1067,255),(1483,255),(1056,1143)]
    return poly([(x,-y) for x,y in p])
def wordmark():
    h=re.search(r"h: '([^']+)'",BR).group(1); r=re.search(r"path: '([^']+)'",BR).group(1)
    r=svgpath(r).simplify(14)
    # the traced file has a small nick where the D meets its star; both edges are one straight line
    nick={(53785,17125),(52245,14736),(52235,14982)}
    fix=lambda p: Polygon([c for c in p.exterior.coords if (int(c[0]),int(c[1])) not in nick],[i.coords for i in p.interiors])
    return svgpath(h).simplify(40), MultiPolygon([fix(p) for p in polys(r)])
STAR=P('58,2 65,36 98,42 69,58 75,93 50,69 20,86 34,56 6,36 41,34'); STAR=A.scale(STAR,1,-1,origin=(0,0))

_f={}
def text(s,font='black-wide-italic',size=1.0,track=0.0):
    if font not in _f:
        f=TTFont(HERE+f'fonts/saira-{font}.ttf'); _f[font]=(f,f.getGlyphSet(),f.getBestCmap(),f['head'].unitsPerEm)
    f,gs,cm,u=_f[font]; x=0; out=[]
    kern={}
    for ch in s:
        n=cm[ord(ch)]; pen=DecomposingRecordingPen(gs); gs[n].draw(pen); polys=[];cur=[]
        for op,a in pen.value:
            if op=='moveTo': cur=[a[0]]
            elif op=='lineTo': cur.append(a[0])
            elif op=='qCurveTo':
                pts=list(a); p0=cur[-1]
                if pts[-1] is None: pts=pts[:-1]
                on=[]
                for i in range(len(pts)-1):
                    c=pts[i]; e=pts[i+1] if i==len(pts)-2 else ((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2); on.append((c,e))
                for c,e in on:
                    for k in range(1,13):
                        t=k/12; cur.append(((1-t)**2*p0[0]+2*t*(1-t)*c[0]+t*t*e[0],(1-t)**2*p0[1]+2*t*(1-t)*c[1]+t*t*e[1]))
                    p0=e
            elif op in('closePath','endPath'):
                if len(cur)>2: polys.append(cur)
        if polys:
            # non-zero winding: union outers, subtract opposite direction
            def area(l): return sum(l[i][0]*l[(i+1)%len(l)][1]-l[(i+1)%len(l)][0]*l[i][1] for i in range(len(l)))/2
            big=max(polys,key=lambda l:abs(area(l))); sg=area(big)>0
            o=unary_union([Polygon(l).buffer(0) for l in polys if (area(l)>0)==sg]); h=[Polygon(l).buffer(0) for l in polys if (area(l)>0)!=sg]
            if h: o=o.difference(unary_union(h))
            out.append(A.translate(o,x,0))
        x+=gs[n].width+track*u
    return A.scale(unary_union(out),size/u,size/u,origin=(0,0))
def polys(g):
    if g.is_empty: return []
    return [p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' and p.area>1e-9]
def svg(g,prec=2):
    d=''
    for p in polys(g):
        for r in [p.exterior,*p.interiors]:
            d+='M'+'L'.join(f'{x:.{prec}f} {-y:.{prec}f}' for x,y in list(r.coords)[:-1])+'Z'
    return d
