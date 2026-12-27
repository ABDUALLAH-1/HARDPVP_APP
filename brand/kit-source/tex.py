"""Printed-black texture toolkit: leather grain, worn paper, scratches, light shafts, linework."""
from grade import *; from geo import *
from scipy.ndimage import gaussian_filter as G, map_coordinates
from PIL import ImageDraw
_fbm=fbm
def fbm(h,w,scale=5,oct=6,seed=0):
    """clouds do not need full resolution; the leather grain on top does"""
    f=max(1,round(max(h,w)/960)); 
    if f==1: return _fbm(h,w,scale,oct,seed)
    a=_fbm(-(-h//f),-(-w//f),scale,min(oct,6),seed); return np.asarray(Image.fromarray(a.astype('f')).resize((w,h),Image.BICUBIC))
def rng(s): return np.random.default_rng(s)
def nz(a): return (a-a.min())/(a.max()-a.min()+1e-9)
def band(h,w,s0,s1,seed): n=rng(seed).normal(size=(h,w)).astype('f'); d=G(n,s0)-G(n,s1); return d/d.std()
def leather(h,w,seed=1,k=1.0):
    """pebbled grain lit from the upper left"""
    a=band(h,w,1.1*k,3.2*k,seed)+.5*band(h,w,.6*k,1.4*k,seed+1); b=G(a,.6); gy,gx=np.gradient(b); l=-(gx+gy); return l/l.std()
def smooth(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def worn(h,w,seed=1,scale=4):
    """cloudy, creased wear 0..1"""
    f=fbm(h,w,scale,7,seed); r=1-np.abs(2*fbm(h,w,scale*1.7,7,seed+9)-1); return nz(.6*f+.4*r**3)
def speckle(h,w,seed=1,dens=.0016,k=1.0):
    r=rng(seed); m=(r.random((h,w))<dens).astype('f')*r.random((h,w)).astype('f')**2; return np.clip(G(m,.7*k)*4,0,1)
def scratches(h,w,n=60,seed=1,ang=None,spread=25,lmin=.03,lmax=.35,k=1.0):
    r=rng(seed); S=2; im=Image.new('L',(w*S,h*S)); d=ImageDraw.Draw(im); m=max(h,w)
    for i in range(n):
        a=np.radians((ang if ang is not None else r.uniform(0,180))+r.normal()*spread); L=r.uniform(lmin,lmax)*m; x,y=r.uniform(-.1,1.1)*w,r.uniform(-.1,1.1)*h; c=r.normal()*.12; pts=[]
        for t in np.linspace(0,1,14): pts.append(((x+np.cos(a+c*t)*L*t)*S,(y+np.sin(a+c*t)*L*t)*S))
        d.line(pts,fill=int(r.uniform(30,190)*r.random()),width=max(1,int(S*k*r.choice([.5,.5,1]))))
    o=np.asarray(im.resize((w,h),Image.LANCZOS)).astype('f')/255; br=fbm(h,w,26,4,seed+3); return o*smooth(br,.38,.62)
def rast(h,w,g=None,lines=None,width=1.0,SS=3):
    im=Image.new('L',(w*SS,h*SS)); d=ImageDraw.Draw(im); q=lambda c:[(x*SS,y*SS) for x,y in c]
    if g is not None:
        for p in sorted(polys(g),key=lambda p:-Polygon(p.exterior).area):
            d.polygon(q(p.exterior.coords),fill=255)
            for r in p.interiors: d.polygon(q(r.coords),fill=0)
    for l in lines or []: d.line(q(l),fill=255,width=max(1,int(round(width*SS))),joint='curve')
    return np.asarray(im.resize((w,h),Image.LANCZOS)).astype('f')/255
def outline(g): return [list(r.coords) for p in polys(g) for r in [p.exterior,*p.interiors]]
def place(g,cx,cy,w=None,h=None): return fit(A.scale(g,1,-1,origin=(0,0)),w,h,(cx,cy))   # y down
def erode(m,h,w,seed,amt=.5): return m*(1-amt+amt*smooth(fbm(h,w,60,4,seed),.35,.62))*(1-.5*amt*smooth(fbm(h,w,5,4,seed+2),.5,.75))
C=lambda *c: np.array(c,'f')
def shafts(h,w,origin=(1.02,-.18),angle=140,spread=40,seed=3,soft=.8):
    """broad, soft-edged beams with a few thin gaps, faint rainbow split at the source"""
    out=[rays(h,w,origin,angle+o,spread,seed,soft)[...,0] for o in(-.32,0,.32)]; s=np.stack(out,-1); y,x=np.mgrid[0:h,0:w].astype('f'); f=.55+.75*fbm(h,w,3,5,seed+7); return s*f[...,None]
def bgsave(o,path): save(np.clip(o,0,1),path,optimize=True)
