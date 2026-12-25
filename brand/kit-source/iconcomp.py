"""Two stars each draw half of the H, meet at its notch, strike, and the impact lights and spins it."""
from bancomp import *; from iconrender import N,HIT; import json, glob
OFF=(12,18); T0=17
class IC(Comp):
    def __init__(s,d,size):
        from kit import load
        s.d=d; s.L=lambda n: np.nan_to_num(load(os.path.abspath(f'{d}/{n}.exr'))); s.h=s.w=size; s.yy,s.xx=np.mgrid[0:size,0:size].astype('f'); s.rays=rays(size,size,(.95,-.3),122,32,1)*(.45+.9*fbm(size,size,3.2,5,11)[...,None]); s.dust=dust(size,size,34,1)
        s.lit=s.L('lit')[...,:3]; s.dark=s.L('dark')[...,:3]; s.m=s.L('mlit')[...,3:]
        p=np.array(json.load(open(d+'/outline.json')))*size; q=np.roll(p,-1,0); seg=np.hypot(*(q-p).T); cum=np.r_[0,np.cumsum(seg)]; s.per=cum[-1]; s.p,s.q,s.cum,s.seg=p,q,cum,seg
        # the notch: the reflex corner with the lowest point of the upper cut
        k=int(np.argmin([np.hypot(x-size*.575,y-size*.50) for x,y in p])); s.s1=cum[k]
        best=np.full((size,size),1e9,'f'); arc=np.zeros((size,size),'f')
        for i in range(len(p)):
            d_=(q[i]-p[i])/seg[i]; t=np.clip((s.xx-p[i,0])*d_[0]+(s.yy-p[i,1])*d_[1],0,seg[i]); r=np.hypot(s.xx-p[i,0]-t*d_[0],s.yy-p[i,1]-t*d_[1]); w=r<best; best[w]=r[w]; arc[w]=(cum[i]+t)[w]
        s.dist=best; s.rel=((arc-s.s1)%s.per)/s.per    # 0 and 1 are the notch, .5 is where both stars start
    def at(s,rel):
        a=(s.s1+(rel%1)*s.per)%s.per; i=min(int(np.searchsorted(s.cum,a,side='right'))-1,len(s.p)-1); d=(s.q[i]-s.p[i])/s.seg[i]; return s.p[i]+d*(a-s.cum[i]),d
    def frame(s,f):
        w=s.w; cols=((.05,.32,1),(.16,.74,1)); hot=np.exp(-(f-HIT)/2.6) if f>=HIT else 0
        if f<HIT:
            on=1-smooth((f-OFF[0])/(OFF[1]-OFF[0])); a=s.lit*on+s.dark*(1-on)*1.0; m=s.m
            b=(f-1)/11
            if 0<b<1: u=(s.xx+s.yy*SL)/w; a=a*(1+m*(1.5*np.exp(-((u-(.15+b*1.25))/.07)**2)*np.sin(np.pi*b))[...,None])
        else: a=s.L(f'{f:03d}')[...,:3]; m=s.L(f'm{f:03d}')[...,3:]; on=1
        a=a+s.rays*np.array([.30,.68,1.])*(.10+.24*on+.5*hot)*(1-m*.92)+s.dust*.3*(1-m*.8)
        line=max(.6,w*.0035); q=(f+1-T0)/(HIT-T0)
        if 0<q<=1.0:
            e=min(q,1)**1.45; g=np.exp(-(s.dist/line)**2)+.16*np.exp(-s.dist/(w*.012)); star=np.zeros_like(a)
            for sd,col in((0,cols[0]),(1,cols[1])):
                rel=.5-.5*e if sd==0 else .5+.5*e; done=(s.rel>=rel)&(s.rel<=.5) if sd==0 else (s.rel<=rel)&(s.rel>.5); gap=np.abs(s.rel-rel); a=a+(g*done*(1.0+5*np.exp(-gap/.045)))[...,None]*np.array(col)*1.5
                P,d=s.at(rel); d=d*(-1 if sd==0 else 1); star+=s.comet(P[0],P[1],d[0],d[1],w*.06,w*.105,f*(17 if sd else -17),col,1.0)
            a=a+star+blur(np.minimum(star,2.5),w*.085)*s.lit*m*11
        if f>=HIT:
            k=f-HIT; P,_=s.at(0); r=np.hypot(s.xx-P[0],s.yy-P[1])/w; a=a+(np.exp(-(r/.075)**1.15)*8*np.exp(-k/1.7))[...,None]*np.array([.4,.8,1])
            if k<4: a=a+(np.exp(-(s.dist/line)**2)*3*np.exp(-k/1.0))[...,None]*np.array([.2,.7,1])
            R=np.random.default_rng(11)
            for j in range(44):
                th=R.uniform(0,2*np.pi); sp=R.uniform(.25,1); D=sp*(1-np.exp(-(k+.7)/5))*w*.62; x=P[0]+np.cos(th)*D; y=P[1]+np.sin(th)*D+w*.0009*k*k; b=np.exp(-k/5)*R.uniform(.5,1); le=2+w*.03*np.exp(-k/3)
                if b<.02 or not(0<x<w and 0<y<w): continue
                R0=int(le*3+4); x0,x1,y0,y1=max(0,int(x)-R0),min(w,int(x)+R0),max(0,int(y)-R0),min(w,int(y)+R0); X=s.xx[y0:y1,x0:x1]-x; Y=s.yy[y0:y1,x0:x1]-y; ux,uy=np.cos(th),np.sin(th)
                a[y0:y1,x0:x1]+=(b*3.2*np.exp(-((X*ux+Y*uy)/le)**2-((X*-uy+Y*ux)/max(w*.0024,.6))**2))[...,None]*np.array([.4,.85,1])
        return a
    def out(s,f): return finish(s.frame(f),bloom=.5,grain_amt=0,contrast=.45,exposure=1.05,vig=.3)
if __name__=='__main__':
    c=IC(sys.argv[1],int(sys.argv[2])); fs=[int(x) for x in sys.argv[4].split(',')]; im=[c.out(f) for f in fs]; n=6; im+=[np.zeros_like(im[0])]*((-len(im))%n); save(np.concatenate([np.concatenate(im[i:i+n],1) for i in range(0,len(im),n)],0),sys.argv[3])
