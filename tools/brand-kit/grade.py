import numpy as np
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
from PIL import Image
def enc(x): x=np.clip(x,0,1); return np.where(x<=.0031308,x*12.92,1.055*x**(1/2.4)-.055)
def blur(a,s):
    if s<3: return np.stack([gaussian_filter(a[...,c],s) for c in range(3)],-1)
    f=max(1,int(s/3)); h,w=a.shape[:2]; H,W=(h+f-1)//f*f,(w+f-1)//f*f
    p=np.pad(a,((0,H-h),(0,W-w),(0,0)),'edge').reshape(H//f,f,W//f,f,3).mean((1,3))
    p=np.stack([gaussian_filter(p[...,c],s/f) for c in range(3)],-1)
    yy=(np.arange(h)+.5)/f-.5; xx=(np.arange(w)+.5)/f-.5; g=np.meshgrid(yy,xx,indexing='ij')
    return np.stack([map_coordinates(p[...,c],g,order=1,mode='nearest') for c in range(3)],-1)
def tone(x,k=1.0):
    """Shoulder on the brightest channel, so blue stays blue; only very hot light burns to white."""
    x=np.maximum(x*k,0); m=x.max(-1,keepdims=True)+1e-6; t=.55
    c=np.where(m<t,m,t+(1-t)*(1-np.exp(-(m-t)/(1-t)))); y=x/m*c
    w=np.clip((m-1.1)/5,0,1)**.8*.85; return y*(1-w)+c*w
def grain(shape,amt,seed=3):
    r=np.random.default_rng(seed); n=r.normal(size=shape[:2]).astype('f'); n=gaussian_filter(n,.6); n/=n.std(); return n[...,None]*amt
def rays(h,w,origin,angle,spread,seed=1,soft=1.0):
    """fan of light shafts from a point off frame; angle in degrees from +x, y down"""
    y,x=np.mgrid[0:h,0:w].astype('f'); dx=x-origin[0]*w; dy=y-origin[1]*h; th=np.degrees(np.arctan2(dy,dx)); d=np.hypot(dx,dy)/w
    r=np.random.default_rng(seed); t=np.linspace(-1,1,400); v=np.zeros(400)
    for f,a in((9,1),(21,.8),(47,.45)): k=gaussian_filter(r.normal(size=400),400/f/2,mode='wrap'); v+=a*k/k.std()
    v=(v-v.min())/(v.max()-v.min()); u=(th-angle)/spread; fall=np.clip(1-u*u,0,1)**1.5
    s=np.interp(np.clip(u,-1,1),t,v)**1.8; return (s*fall*np.exp(-d*1.5/soft))[...,None]
def fbm(h,w,scale=5,oct=6,seed=0):
    r=np.random.default_rng(seed); out=np.zeros((h,w),'f'); a=1; m=max(h,w)
    for o in range(oct):
        n=scale*2**o; gh,gw=int(np.ceil(h/m*n))+3,int(np.ceil(w/m*n))+3; g=r.random((gh,gw)).astype('f')
        yy,xx=np.mgrid[0:h,0:w].astype('f'); out+=a*map_coordinates(g,[yy/m*n+.7,xx/m*n+.7],order=3 if o<4 else 1); a*=.55
    return (out-out.min())/(out.max()-out.min())
def finish(a,exposure=1.0,contrast=.0,bloom=.5,grain_amt=.012,vig=.35,ca=0,seed=3,lift=0.0):
    a=np.nan_to_num(a[...,:3]); h,w=a.shape[:2]; m=max(h,w)
    if bloom:
        hi=np.maximum(a-.55,0); hi=hi/(1+hi*.12)
        a=a+bloom*(blur(hi,m*.004)*.35+blur(hi,m*.016)*.3+blur(hi,m*.06)*.25)
    y,x=np.mgrid[0:h,0:w].astype('f'); d=np.hypot((x/w-.5)*1.05,(y/h-.5))*1.42
    a=a*(1-vig*np.clip(d,0,1.2)[...,None]**2.4); o=enc(tone(a*exposure)+lift)
    if contrast: o=o*(1-contrast)+contrast*(o*o*(3-2*o))*1.06
    if grain_amt: o=o+grain(o.shape,grain_amt,seed)*(.35+1.3*np.clip(o.max(-1,keepdims=True),0,.5))*(1-.5*o.mean(-1,keepdims=True))
    return np.clip(o,0,1)
def save(o,path,**k): Image.fromarray((np.clip(o,0,1)*255+.5).astype('u1')).save(path,**k)
def dust(h,w,n=160,seed=5,color=(.45,.85,1),streak=False):
    r=np.random.default_rng(seed); o=np.zeros((h,w),'f'); m=max(h,w)/1920
    for i in range(n):
        x,y=r.random()*w,r.random()*h; s=(r.random()**3*2.6+.5)*max(m,.5); b=r.random()**2*.9+.08; R=int(s*4)+2
        x0,x1,y0,y1=max(0,int(x)-R),min(w,int(x)+R+1),max(0,int(y)-R),min(h,int(y)+R+1)
        yy,xx=np.mgrid[y0:y1,x0:x1]; o[y0:y1,x0:x1]+=b*np.exp(-((xx-x)**2+(yy-y)**2)/(2*s*s))
    return o[...,None]*np.array(color,'f')
def atmos(a,shaft=.35,origin=(.93,-.25),angle=122,spread=34,color=(.30,.68,1),smoke=.05,dusty=.5,seed=1,mask=None,dn=160):
    """light shafts, drifting haze and dust, added in linear light"""
    h,w=a.shape[:2]; a=a[...,:3].copy(); f=fbm(h,w,3.2,5,seed+10); c=np.array(color,'f')
    s=rays(h,w,origin,angle,spread,seed)*(.45+.9*f[...,None]); m=1 if mask is None else mask
    a+=shaft*s*c*m; low=np.linspace(0,1,h)[:,None]**1.5*1.0
    a+=smoke*(np.clip(f-.42,0,1)*2.2)[...,None]*np.array([.12,.42,1])*m*(.35+low[...,None])
    a+=dusty*dust(h,w,dn,seed)*(.25+2*s); return a
