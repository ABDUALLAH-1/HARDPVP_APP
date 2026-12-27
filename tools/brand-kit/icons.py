"""HARDPVP icon set. Drawn on a 100 grid, y down, then flipped. Straight cuts, the logo's lean, no hairlines."""
from geo import *
from geo import text as _text
J=dict(join_style=2,mitre_limit=5)
def ln(pts,w,cap=2,closed=False):
    l=LineString(pts+[pts[0],pts[1]] if closed else pts); return l.buffer(w/2,cap_style=cap,**J)
def r(x,y,w,h): return box(x,y,x+w,y+h)
def lean(x,y,w,h): k=h*SL; return poly([(x+k,y),(x+k+w,y),(x+w,y+h),(x,y+h)])
def rot(g,a,c=(50,50)): return A.rotate(g,a,origin=c)
def ngon(cx,cy,R,n,a=0,sx=1): return poly([(cx+sx*R*math.cos(math.radians(a+360*i/n)),cy+R*math.sin(math.radians(a+360*i/n))) for i in range(n)])
def U(*g): return unary_union([x for x in g])
def mir(g,c=50): return A.scale(g,-1,1,origin=(c,0))
def slash(x,w=5,y0=-20,y1=120): h=y1-y0; return poly([(x+(100-y0-50)*SL,y0),(x+(100-y0-50)*SL+w,y0),(x+(50-y1)*SL+w,y1),(x+(50-y1)*SL,y1)])
star0=P('58,2 65,36 98,42 69,58 75,93 50,69 20,86 34,56 6,36 41,34')
def star(cx,cy,s): return A.translate(A.scale(A.translate(star0,-52,-49),s/96,s/96,origin=(0,0)),cx,cy)
def T(s,w=None,h=None,c=(50,50),font='black-wide-italic',track=0):
    return fit(A.scale(_text(s,font,100,track),1,-1,origin=(0,0)),w,h,c)
I={}
def icon(f): I[f.__name__.strip('_')]=f; return f
@icon
def mark(): return A.translate(A.scale(fit(_mark(),w=96),1,-1,origin=(0,0)),50,50)
@icon
def comet():
    s=star(65,35,68); w=poly([(47,28),(72,58),(1,99)]); return U(s,w).difference(poly([(40,54),(46,60),(1,99)]))
@icon
def star_(): return star(50,50,96)
@icon
def crown():
    c=poly([(4,26),(27,48),(44,12),(56,12),(73,48),(96,26),(88,70),(12,70)]); return U(c,r(12,77,76,13)).difference(poly([(50,36),(59,52),(50,62),(41,52)]))
@icon
def trophy():
    cup=poly([(24,6),(76,6),(74,36),(62,56),(56,60),(56,74),(44,74),(44,60),(38,56),(26,36)]); h=ln([(24,16),(9,16),(12,34),(30,46)],8,2)
    return U(cup,h,mir(h),poly([(34,72),(66,72),(74,82),(74,94),(26,94),(26,82)])).difference(star(50,30,26))
@icon
def swords():
    b=U(poly([(44.5,2),(50,-8),(55.5,2),(55.5,66),(44.5,66)]),r(30,66,40,9),r(45,75,10,20),r(41,95,18,9)); a=rot(b,43,(50,50)); c=rot(b,-43,(50,50))
    return U(a.difference(c.buffer(4.5,**J)),c)
@icon
def skull():
    h=poly([(22,8),(78,8),(94,26),(94,54),(80,68),(80,92),(20,92),(20,68),(6,54),(6,26)]); e=poly([(18,36),(43,44),(39,60),(21,58)])
    return h.difference(U(e,mir(e),poly([(50,58),(57,72),(43,72)]),r(33,80,6,14),r(47,80,6,14),r(61,80,6,14)))
@icon
def pin():
    return poly([(30,2),(70,2),(90,22),(90,46),(50,99),(10,46),(10,22)]).difference(rot(r(35,19,30,30),45,(50,34)))
@icon
def map_():
    p=U(poly([(4,20),(31,8),(31,80),(4,92)]),poly([(36,8),(63,20),(63,92),(36,80)]),poly([(68,20),(95,8),(95,80),(68,92)]))
    return p.difference(U(ln([(12,70),(26,52),(44,62),(56,40)],6,2),rot(ln([(76,24),(88,36)],6),0),rot(ln([(88,24),(76,36)],6),0)))
@icon
def mic():
    c=poly([(38,2),(62,2),(70,10),(70,50),(62,58),(38,58),(30,50),(30,10)]); return U(c.difference(U(r(54,17,22,6),r(54,31,22,6))),ln([(16,38),(16,56),(32,72),(68,72),(84,56),(84,38)],9,2),r(45,72,10,16),r(28,87,44,10))
@icon
def headset():
    b=ln([(13,54),(13,34),(33,11),(67,11),(87,34),(87,54)],10,2); e=poly([(6,50),(28,46),(28,84),(14,84),(6,76)])
    return U(b,e,mir(e),ln([(87,78),(87,86),(80,93),(62,93)],7,2),r(46,86,18,13))
@icon
def ticket():
    t=poly([(14,24),(98,24),(92,43),(84,46),(81,57),(87,61),(82,78),(-2,78),(4,60),(11,57),(14,46),(9,42)]); return t.difference(U(star(38,51,34),*[lean(62+0-i*3.4,30+i*12,5,7) for i in range(4)]))
@icon
def rules():
    d=poly([(14,2),(66,2),(88,24),(88,98),(14,98)]); c=[ln([(24,y),(30,y+6),(40,y-6)],6,2) for y in(38,58,78)]
    return U(d.difference(U(poly([(64,-2),(64,26),(92,26)]),*c,*[r(48,y-3,28,7) for y in(38,58,78)])),poly([(70,4),(86,20),(70,20)]))
@icon
def shield():
    s=poly([(50,2),(92,16),(88,58),(70,82),(50,98),(30,82),(12,58),(8,16)]); return s.difference(A.translate(fit(A.scale(_mark(),1,-1,origin=(0,0)),w=56),50,46))
@icon
def gift():
    b=U(r(6,30,88,20),r(13,55,74,42)); bow=U(ln([(50,28),(30,24),(22,10),(38,8),(50,28)],8,2),mir(ln([(50,28),(30,24),(22,10),(38,8),(50,28)],8,2)))
    return U(b.difference(r(41,28,4,80)).difference(r(55,28,4,80)),bow)
@icon
def alert():
    return poly([(42,4),(58,4),(98,82),(90,95),(10,95),(2,82)]).difference(U(poly([(43,30),(57,30),(54,64),(46,64)]),r(44,71,12,11)))
@icon
def gear():
    g=ngon(50,50,36,16,11.25)
    for i in range(8): g=U(g,rot(poly([(39,2),(61,2),(65,20),(35,20)]),45*i))
    return g.difference(ngon(50,50,17,6,0))
@icon
def check(): return poly([(4,54),(20,38),(39,57),(78,12),(96,27),(41,90)])
@icon
def cross(): return U(rot(r(40,-6,20,112),45),rot(r(40,-6,20,112),-45))
@icon
def f1key():
    k=poly([(14,4),(86,4),(96,14),(96,84),(86,94),(14,94),(4,84),(4,14)]); inner=poly([(20,12),(80,12),(86,18),(86,68),(80,74),(20,74),(14,68),(14,18)])
    return k.difference(inner.buffer(3.5,**J).difference(inner)).difference(T('F1',h=34,c=(49,43)))
@icon
def download(): return U(poly([(39,2),(61,2),(61,36),(82,36),(50,70),(18,36),(39,36)]),poly([(4,62),(17,62),(17,83),(83,83),(83,62),(96,62),(96,97),(4,97)]))
@icon
def link():
    c=poly([(14,-2),(38,-2),(52,12),(52,46),(38,60),(14,60),(0,46),(0,12)]); c=c.difference(poly([(18,12),(34,12),(39,17),(39,41),(34,46),(18,46),(13,41),(13,17)]))
    a=rot(A.translate(c,24,21),45,(50,50)); a1=A.translate(a,-19,19); b=A.translate(a,19,-19); 
    return U(a1.difference(b.buffer(4,**J).intersection(box(50,0,120,100).union(box(0,0,50,46)))),b.difference(a1.buffer(4,**J).intersection(box(0,50,60,120))))
@icon
def megaphone():
    h=poly([(4,38),(30,34),(74,8),(74,82),(30,60),(4,56)]); return U(h.difference(r(30,20,5,60)),poly([(16,60),(34,64),(42,94),(24,94)]),ln([(84,30),(97,22)],7,2),ln([(85,46),(99,46)],7,2),ln([(84,62),(97,70)],7,2))
@icon
def refresh():
    a=ngon(50,50,43,8,22.5).difference(ngon(50,50,27,8,22.5)); a=a.difference(U(poly([(50,50),(120,20),(120,62)]),poly([(50,50),(-20,80),(-20,38)])))
    h=poly([(66,48),(104,48),(85,72)]); h2=poly([(34,52),(-4,52),(15,28)]); return U(a.difference(U(h.buffer(4,**J),h2.buffer(4,**J))),h,h2)
def bars(n=6,ghost=False):
    o=[]; w=11.4; g=(100-6*w-60*SL)/5 
    for i in range(6): o.append(lean(i*(w+1.0),20,w-3.4,60))
    return o
@icon
def ranks():
    o=[]; 
    for i in range(5): h=26+i*17; k=h*SL; x=2+i*17.5-0; o.append(poly([(x-6+k*.36,97-h),(x+7+k*.36,97-h),(x+7,97),(x-6,97)]))
    return fit(U(*o),w=96,c=(50,50))
@icon
def podium():
    return U(poly([(35,44),(65,44),(65,97),(35,97)]).difference(T('1',h=24,c=(49,68))),poly([(4,62),(31,62),(31,97),(4,97)]),poly([(69,72),(96,72),(96,97),(69,97)]),star(50,21,40))
@icon
def crosshair():
    c=ngon(50,50,40,8,22.5).difference(ngon(50,50,28,8,22.5)); return U(c.difference(U(r(44,0,12,100),r(0,44,100,12))),r(46,1,8,30),r(46,69,8,30),r(1,46,30,8),r(69,46,30,8),rot(r(44,44,12,12),45))
@icon
def vote():
    s=poly([(28,2),(72,2),(72,48),(28,48)]).difference(ln([(37,24),(46,33),(63,14)],8,2)); return U(s,poly([(12,40),(22,40),(22,54),(78,54),(78,40),(88,40),(97,62),(97,97),(3,97),(3,62)]).difference(r(24,70,52,8)))
@icon
def calendar(): return U(poly([(4,14),(96,14),(96,34),(4,34)]).difference(U(r(22,10,11,14),r(67,10,11,14))),poly([(4,40),(96,40),(96,97),(4,97)]).difference(star(50,68,46)),r(24,3,7,18),r(69,3,7,18))
@icon
def bracket():
    w=9; return U(ln([(4,14),(34,14),(34,42),(4,42)],w,2),ln([(4,60),(34,60),(34,88),(4,88)],w,2),ln([(34,28),(58,28),(58,74),(34,74)],w,2),ln([(58,51),(70,51)],w,2),star(82,51,34))
@icon
def flag(): return U(r(10,2,11,96),poly([(26,8),(94,8),(78,33),(94,58),(26,58)]).difference(U(poly([(50,16),(60,16),(57,38),(53,38)]),r(51,42,8,8))))
@icon
def gavel():
    h=U(r(26,14,48,30),r(18,9,10,40),r(72,9,10,40),r(44,49,12,54)); return U(A.translate(rot(h,-45,(50,40)),4,-2).intersection(box(-9,-9,120,84)),poly([(6,84),(56,84),(62,97),(0,97)]))
@icon
def pen():
    p=U(poly([(38,-6),(62,-6),(62,10),(38,10)]),poly([(38,15),(62,15),(62,76),(50,100),(38,76)]).difference(r(48,15,4,56))); return U(A.translate(rot(p,42),2,-3),r(4,90,42,8))
@icon
def boost():
    o=poly([(50,1),(84,26),(84,74),(50,99),(16,74),(16,26)]); i=poly([(50,15),(72,32),(72,68),(50,85),(28,68),(28,32)]); k=poly([(50,27),(62,38),(62,62),(50,73),(38,62),(38,38)]); return U(o.difference(i),k)
@icon
def roles():
    t=poly([(40,4),(96,4),(96,60),(54,98),(2,46)]); return t.difference(U(rot(r(71,17,13,13),45,(77.5,23.5)),ln([(30,46),(54,70)],7,2),ln([(43,34),(66,57)],7,2)))
@icon
def bulb():
    b=poly([(34,2),(66,2),(88,24),(88,46),(68,68),(68,76),(32,76),(32,68),(12,46),(12,24)]); return U(b.difference(ln([(38,34),(50,46),(62,34)],7,2)).difference(r(46.5,46,7,31)),r(32,80,36,7),r(38,90,24,8))
@icon
def allies():
    f=U(r(47,-8,8,112),poly([(59,-6),(96,-6),(86,12),(96,30),(59,30)])); a=A.translate(rot(f,24,(50,60)),-1,2); b=mir(a); return fit(U(a.difference(b.buffer(4,**J)),b),h=96,w=98,c=(50,50))
@icon
def clip(): return U(poly([(4,10),(96,10),(96,90),(4,90)]).difference(U(poly([(38,30),(70,50),(38,70)]),*[r(9,y,9,9) for y in(17,33,49,65,78)],*[r(82,y,9,9) for y in(17,33,49,65,78)])))
@icon
def question(): return poly([(28,3),(72,3),(97,28),(97,72),(72,97),(28,97),(3,72),(3,28)]).difference(U(ln([(33,41),(33,31),(42,23),(59,23),(68,31),(68,41),(51,53),(51,63)],11,2),r(45,72,12,12)))
@icon
def note(): return U(poly([(34,14),(94,2),(94,26),(34,38)]),r(34,20,10,62),r(84,10,10,58),poly([(16,68),(44,68),(44,84),(32,96),(12,96),(6,88),(6,78)]),poly([(66,56),(94,56),(94,72),(82,84),(62,84),(56,76),(56,66)]))
@icon
def lock(): return U(ln([(27,46),(27,24),(39,8),(61,8),(73,24),(73,46)],11,2),poly([(10,44),(90,44),(90,88),(80,98),(20,98),(10,88)]).difference(U(rot(r(43,57,14,14),45,(50,64)),r(46,66,8,18))))
@icon
def door(): return U(poly([(40,4),(94,4),(94,96),(40,96),(40,74),(51,74),(51,85),(83,85),(83,15),(51,15),(51,26),(40,26)]),poly([(4,42),(38,42),(38,26),(66,50),(38,74),(38,58),(4,58)]))
@icon
def terminal(): return poly([(4,10),(96,10),(96,90),(4,90)]).difference(U(ln([(20,34),(38,50),(20,66)],9,2),r(48,62,30,9),r(12,17,76,4)))
@icon
def levelup(): return U(poly([(50,2),(94,44),(94,66),(50,24),(6,66),(6,44)]),poly([(50,36),(94,78),(94,98),(50,58),(6,98),(6,78)]))
@icon
def party():
    def p(x,y,s): return A.translate(A.scale(U(ngon(0,-22,17,8,22.5),poly([(-18,0),(18,0),(30,14),(30,40),(-30,40),(-30,14)])),s,s,origin=(0,0)),x,y)
    m=p(50,54,1.08).difference(star(50,75,26)); l=p(19,46,.78); rr=p(81,46,.78); k=m.buffer(5,**J); return fit(U(l.difference(k),rr.difference(k),m),w=98,c=(50,50))
def _fig(x,y,s): return A.translate(A.scale(U(ngon(0,-24,19,8,22.5),poly([(-20,2),(20,2),(32,16),(32,46),(-32,46),(-32,16)])),s,s,origin=(0,0)),x,y)
@icon
def solo(): return _fig(50,45,1.1).difference(star(50,72,30))
@icon
def duo():
    a=_fig(33,38,.92); b=_fig(65,56,1.02).difference(star(65,81,28)); return fit(U(a.difference(b.buffer(5,**J)),b),h=96,w=98,c=(50,50))
@icon
def bell(): return U(poly([(42,2),(58,2),(58,10),(78,26),(82,66),(94,80),(6,80),(18,66),(22,26),(42,10)]),poly([(38,85),(62,85),(56,97),(44,97)]))
@icon
def folder(): return U(poly([(4,14),(38,14),(46,24),(88,24),(88,36),(20,36),(4,78)]),poly([(24,42),(99,42),(84,90),(4,90)]))
@icon
def queue():
    return U(ngon(50,50,46,8,22.5).difference(U(ngon(50,50,34,8,22.5))),ln([(50,26),(50,52),(66,62)],10,2))
@icon
def one(): return T('1',h=92)
@icon
def two(): return T('2',h=92)
@icon
def three(): return T('3',h=92)
@icon
def v1(): return T('1V1',w=100,track=-.02,font='black-narrow-italic')
@icon
def v2(): return T('2V2',w=100,track=-.02,font='black-narrow-italic')
@icon
def v3(): return T('3V3',w=100,track=-.02,font='black-narrow-italic')
from geo import mark as _mark
def get(n,w=1.0):
    """icon n, centred on the origin, y up, longest side w"""
    g=I[n](); g=A.scale(g,1,-1,origin=(0,0)); return fit(g,w=w,h=w)
NAMES=list(I)
if __name__=='__main__':
    import sys
    cols=9; o=''; c=130
    for i,n in enumerate(NAMES):
        g=get(n,96); x,y=(i%cols)*c+65,(i//cols)*(c+18)+62
        o+=f'<g transform="translate({x},{y})"><path fill-rule="evenodd" fill="#111" d="{svg(g)}"/><text y="68" font-size="12" text-anchor="middle" font-family="Inter">{n}</text></g>'
        o+=f'<g transform="translate({x+54},{y+58}) scale(.2)"><path fill-rule="evenodd" fill="#04a" d="{svg(g)}"/></g>'
    H=((len(NAMES)-1)//cols+1)*(c+18); open('icons.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{cols*c}" height="{H}"><rect width="100%" height="100%" fill="#fff"/>{o}</svg>'); print(cols*c,H,len(NAMES))
