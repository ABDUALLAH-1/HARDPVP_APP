"""Mix the banner's separate lights into a loop: two stars meet behind the wordmark, the hall answers."""
from grade import *; import sys, os
from geo import STAR, polys, A, SL
from PIL import ImageDraw
def smooth(x): x=np.clip(x,0,1); return x*x*(3-2*x)
class Comp:
    def __init__(s,d,NP):
        from kit import load
        g=lambda n: np.nan_to_num(load(os.path.abspath(d)+f'/{n}.exr')[...,:3])
        s.key=[g(f'key{i:02d}') for i in range(NP)]; s.rim=g('rim'); s.back=g('back'); s.st=[g(f's{i}') for i in range(4)]; s.m=load(os.path.abspath(d)+'/m.exr')[...,3:]
        s.h,s.w=s.m.shape[:2]; s.NP=NP; h,w=s.h,s.w; s.yy,s.xx=np.mgrid[0:h,0:w].astype('f'); s.rays=rays(h,w,(.95,-.32),122,32,1)*(.45+.9*fbm(h,w,3.2,5,11)[...,None])
        s.fog=fbm(h,w,4,5,4)[...,None]; s.dust=dust(h,w,60,1)
    def star(s,cx,cy,size,ang):
        """anti-aliased star as a mask"""
        g=A.rotate(A.scale(A.translate(STAR,-52,49),size/96,size/96,origin=(0,0)),ang,origin=(0,0)); k=4; R=int(size)+4; im=Image.new('L',(2*R*k,2*R*k)); d=ImageDraw.Draw(im)
        d.polygon([((x+R)*k,(R-y)*k) for x,y in polys(g)[0].exterior.coords],fill=255); a=np.asarray(im.resize((2*R,2*R),Image.LANCZOS)).astype('f')/255
        out=np.zeros((s.h,s.w),'f'); x0,y0=int(round(cx-R)),int(round(cy-R)); X0,Y0,X1,Y1=max(x0,0),max(y0,0),min(x0+2*R,s.w),min(y0+2*R,s.h)
        if X1>X0 and Y1>Y0: out[Y0:Y1,X0:X1]=a[Y0-y0:Y1-y0,X0-x0:X1-x0]
        return out
    def comet(s,x,y,dx,dy,L,size,ang,col,b):
        """star with a tapering trail behind its direction of travel"""
        n=np.hypot(dx,dy); dx,dy=dx/n,dy/n; u=-((s.xx-x)*dx+(s.yy-y)*dy); v=(s.xx-x)*-dy+(s.yy-y)*dx; t=np.clip(u/L,0,1); wd=size*.30*(1-t)+.6
        tail=np.where((u>0)&(u<L),np.exp(-(v/wd)**2)*(1-t)**1.6,0)
        core=np.where((u>0)&(u<L*.6),np.exp(-(v/(wd*.28))**2)*(1-t/.6).clip(0,1)**1.3,0)
        st=s.star(x,y,size,ang); c=np.array(col,'f'); return b*(tail[...,None]*c*1.7+core[...,None]*(c*.4+.6)*1.5+st[...,None]*(c*.35+.65)*4.0)
    def frame(s,t):
        """t runs 0..1. 0 = everything lit, which is also what Discord shows when the banner is not moving."""
        h,w=s.h,s.w; HIT=.70
        ph=(t*s.NP)%s.NP; i=int(ph); f=ph-i; key=s.key[i]*(1-f)+s.key[(i+1)%s.NP]*f
        since=(t-HIT)%1.0               # time since the stars met
        fade=1-smooth((since-.52)/.24)    # the hall goes dark before the next hit
        flash=np.exp(-since/.045)*smooth(since/.012) if since<.4 else 0
        a=key*(.42+.58*fade+.9*flash)+s.rim*(.34+.66*fade+2.2*flash)+s.back*(.28+.72*fade+2.4*flash)
        for k,S in enumerate(s.st):
            d=since-.02-k*.035; on=smooth(d/.03) if since<.5 else 1; a=a+S*(.10+.90*fade*on+2.0*np.exp(-max(d,0)/.05)*(d>0))
        a=a+s.rays*np.array([.30,.68,1.])*(.13+.27*fade+.5*flash)*(1-s.m*.92)
        behind=np.zeros_like(a); front=np.zeros_like(a); q=(t-(HIT-.26))/.26; cx,cy=w*.5,h*.415
        if 0<q<1:
            e=q**1.7; sz=h*.135
            for sd,col in((-1,(.05,.28,1)),(1,(.16,.72,1))):
                X0,Y0=cx+sd*w*.66,cy-sd*h*.40; x=X0+(cx-X0)*e; y=Y0+(cy-Y0)*e; b=smooth(q/.12); c=s.comet(x,y,cx-X0,cy-Y0,w*(.10+.30*q),sz,sd*q*200,col,b); behind+=c
                wash=blur(np.minimum(c,2.5),h*.075); front+=wash*key*9; hz=h*.755; ref=np.minimum(c,.5)[::-1]; sh=int(round(2*hz-h)); ref=np.roll(ref,sh,0); ref[:int(hz)]=0; behind+=np.stack([gaussian_filter(ref[...,k],(h*.07,h*.035)) for k in range(3)],-1)*.28*(.1+1.2*s.fog)
        if since<.30:
            r=np.hypot((s.xx-cx),(s.yy-cy)*1.25)/w; behind+=(flash*np.exp(-(r/.10)**1.2)*7)[...,None]*np.array([.45,.8,1.])
            rr=.03+since*1.9; behind+=(np.exp(-((r-rr)/.010)**2)*np.exp(-since/.06)*.55)[...,None]*np.array([.15,.6,1.])
            R=np.random.default_rng(9)
            for j in range(46):
                th=R.uniform(0,2*np.pi); sp=R.uniform(.25,1.0); d=sp*(1-np.exp(-since/.10))*w*.55; x=cx+np.cos(th)*d; y=cy+np.sin(th)*d*.75+h*.9*since**2*3; b=np.exp(-since/.085)*R.uniform(.5,1); le=3+w*.03*np.exp(-since/.05)
                if 0<x<w and 0<y<h*1.0:
                    ux,uy=np.cos(th),np.sin(th)*.75; x0,x1,y0,y1=int(max(0,x-le-3)),int(min(w,x+le+3)),int(max(0,y-le-3)),int(min(h,y+le+3)); X=s.xx[y0:y1,x0:x1]-x; Y=s.yy[y0:y1,x0:x1]-y; uu=X*ux+Y*uy; vv=X*-uy+Y*ux
                    front[y0:y1,x0:x1]+=(b*3*np.exp(-(uu/le)**2-(vv/(w*.0011))**2))[...,None]*np.array([.35,.8,1.])
        return a+behind*(1-s.m)+front+s.dust*.35
    def out(s,t): return finish(s.frame(t),bloom=.55,grain_amt=0,contrast=.45,exposure=1.05,vig=.3)
