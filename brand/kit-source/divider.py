"""Divider: a row of the app's leaning rank bars. Light runs in from both ends and meets at the H."""
from grade import *; from geo import *; import os
from PIL import ImageDraw
W,H=1200,80; SS=4
def rast(g):
    im=Image.new('L',(W*SS,H*SS)); d=ImageDraw.Draw(im)
    for p in polys(g):
        d.polygon([((x)*SS,(H-y)*SS) for x,y in p.exterior.coords],fill=255)
        for r in p.interiors: d.polygon([((x)*SS,(H-y)*SS) for x,y in r.coords],fill=0)
    return np.asarray(im.resize((W,H),Image.LANCZOS)).astype('f')/255
k=H*SL; body=poly([(0,0),(W-k,0),(W,H),(k,H)]); BODY=rast(body); IN=rast(body.buffer(-3,join_style=2)); RIM=BODY-IN
mk=Image.open('ex/divmark.png').convert('RGBA'); mw=96; mh=int(mk.height*mw/mk.width); mk=np.asarray(mk.resize((mw,mh),Image.LANCZOS)).astype('f')/255
MA=np.zeros((H,W)); MC=np.zeros((H,W,3)); y0,x0=(H-mh)//2,(W-mw)//2; MA[y0:y0+mh,x0:x0+mw]=mk[...,3]; lin=lambda x: np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4); MC[y0:y0+mh,x0:x0+mw]=lin(mk[...,:3])
bh=30; by=(H-bh)/2; step=15; bw=8.5; ticks=[]; cx=W/2
for sd in(-1,1):
    for i in range(33):
        c=cx+sd*(80+i*step)
        if 34<c<W-34: ticks.append((c,sd,rast(A.translate(poly([(-bw/2-bh*SL/2,0),(bw/2-bh*SL/2,0),(bw/2+bh*SL/2,bh),(-bw/2+bh*SL/2,bh)]),c,by))))
D=lin(np.array([0,74,173])/255); I_=lin(np.array([93,224,230])/255); col=lambda u: D*(1-u)*1.6+I_*u
span=max(abs(c-cx) for c,_,_ in ticks); yy,xx=np.mgrid[0:H,0:W].astype('f'); GR=(xx/W)[...,None]
def frame(t):
    HIT=.52; a=np.zeros((H,W,3))+np.array([.0009,.0022,.006]); a+=RIM[...,None]*(D*(1-GR)*1.5+I_*GR)*.55
    q=t/HIT; pos=span*(1.12-1.12*(q**1.25)) if q<1 else None; s=(t-HIT)%1.0
    for c,sd,m in ticks:
        d=abs(c-cx); u=c/W; b=.26
        if pos is not None: z=(d-pos)/span; b+=2.6*np.exp(-max(z,0)/.10)*(1 if z>=0 else np.exp(z/.012))
        if s<.48: r=s*2.6*span; z=(r-d)/span; b+=(1-min(max((s-.26)/.20,0),1))**2*1.15*(np.exp(-z/.35)*np.exp(-s/.22) if z>=0 else 0)
        a+=m[...,None]*(col(u)*b+max(b-1.3,0)*.30)
    fl=np.exp(-s/.10)*(1-np.exp(-s/.012))*(1-min(s/.47,1)**4) if s<.48 else 0
    r=np.hypot((xx-cx)/95,(yy-H/2)/42); a+=(fl*1.5*np.exp(-r**2))[...,None]*np.array([.10,.45,1.])
    M=MA[...,None]; a=a*(1-M)+MC*M*(.92+2.6*fl); return a
def out(t):
    o=finish(frame(t),bloom=.55,grain_amt=0,contrast=.25,vig=0,exposure=1.05); return np.concatenate([o,BODY[...,None]],-1)
if __name__=='__main__':
    N=48; os.makedirs('divf',exist_ok=True); os.makedirs('out/divider',exist_ok=True)
    fr=[out((i+.0)/N) for i in range(N)]
    for i,f in enumerate(fr): f=f.copy(); f[...,3]=(f[...,3]>.5); save(f,f'divf/{i:03d}.png')
    still=out(.60); save(still,'out/divider/divider-still.png')
