"""Animated server icon on the leather background: two stars draw the H, meet at its notch, strike, and it spins once."""
from statics import *; from comet import Comp; import json, glob, icons
N,HIT,T0,OFF=80,44,17,(12,18)
sm=lambda x,a,b: float(smooth(np.array(x,'f'),a,b))
class I2(Comp):
    def __init__(s,d,size):
        s.h=s.w=size; s.yy,s.xx=np.mgrid[0:size,0:size].astype('f'); s.D=layers(size,size,**{**KW['sq'],'k':.95*size/1024,'ghost':.8}); s.P={os.path.basename(f)[:-4]:np.asarray(Image.open(f)).astype('f')/255 for f in glob.glob(d+'/*.png')}
        p=np.array(json.load(open(d+'/outline.json')))*size; q=np.roll(p,-1,0); seg=np.hypot(*(q-p).T); cum=np.r_[0,np.cumsum(seg)]; s.per=cum[-1]; s.p,s.q,s.cum,s.seg=p,q,cum,seg
        o=list(polys(icons.get('mark',1))[0].exterior.coords)[:-1]; k=int(np.argmin([np.hypot(x-.066,y+.012) for x,y in o])); s.s1=cum[k]
        best=np.full((size,size),1e9,'f'); arc=np.zeros((size,size),'f')
        for i in range(len(p)):
            d_=(q[i]-p[i])/seg[i]; t=np.clip((s.xx-p[i,0])*d_[0]+(s.yy-p[i,1])*d_[1],0,seg[i]); r=np.hypot(s.xx-p[i,0]-t*d_[0],s.yy-p[i,1]-t*d_[1]); w=r<best; best[w]=r[w]; arc[w]=(cum[i]+t)[w]
        s.dist=best; s.rel=((arc-s.s1)%s.per)/s.per
    def at(s,rel):
        a=(s.s1+(rel%1)*s.per)%s.per; i=min(int(np.searchsorted(s.cum,a,side='right'))-1,len(s.p)-1); d=(s.q[i]-s.p[i])/s.seg[i]; return s.p[i]+d*(a-s.cum[i]),d
    def out(s,f):
        w=s.w; cols=((.05,.32,1),(.16,.74,1)); hot=np.exp(-(f-HIT)/2.4) if f>=HIT else 0.; lit=s.P['lit']
        if f<HIT:
            on=1-sm(f,*OFF); L=lit[...,:3]*1.10*on+s.P['dark'][...,:3]*(1-on); m=lit[...,3:]; b=(f-1)/11
            if 0<b<1: u=(s.xx+s.yy*SL)/w; L=L*(1+(.75*np.exp(-((u-(.15+b*1.25))/.07)**2)*np.sin(np.pi*b))[...,None])
        else: q=s.P[f'{f:03d}']; L,m,on=q[...,:3]*1.10,q[...,3:],1.
        o=mix(s.D,line=.30+.70*on+2.2*hot,ghost=.35+.65*on+1.6*hot,grid=.5+.5*on+hot,lift=.80+.20*on+.35*hot,noise=.005); o=shadow(o,m[...,0]); o=o+(G(m[...,0],.07*w)*(1-m[...,0])*(.04+.08*on+.35*hot))[...,None]*C(.06,.30,.70); gl=np.zeros((w,w,3),'f'); line=max(.6,w*.0036); q=(f+1-T0)/(HIT-T0)
        if 0<q<=1:
            e=q**1.45; g=np.exp(-(s.dist/line)**2)+.14*np.exp(-s.dist/(w*.012)); star=np.zeros_like(gl)
            for sd,col in((0,cols[0]),(1,cols[1])):
                rel=.5-.5*e if sd==0 else .5+.5*e; done=(s.rel>=rel)&(s.rel<=.5) if sd==0 else (s.rel<=rel)&(s.rel>.5); gap=np.abs(s.rel-rel); gl+=(g*done*(1.0+5*np.exp(-gap/.045)))[...,None]*np.array(col)*1.5; P,d=s.at(rel); d=d*(-1 if sd==0 else 1); star+=s.comet(P[0],P[1],d[0],d[1],w*.06,w*.10,f*(17 if sd else -17),col,1.0)
            gl+=star; L=L+lit[...,:3]*np.minimum(blur(np.minimum(star,2.5),w*.085)*11,1.6)
        if f>=HIT:
            k=f-HIT; P,_=s.at(0); r=np.hypot(s.xx-P[0],s.yy-P[1])/w; gl+=(np.exp(-(r/.065)**1.1)*7*np.exp(-k/1.7))[...,None]*C(.4,.8,1)
            if k<4: gl+=(np.exp(-(s.dist/line)**2)*3*np.exp(-k/1.0))[...,None]*C(.2,.7,1)
            R=np.random.default_rng(11)
            for j in range(44):
                th=R.uniform(0,2*np.pi); sp=R.uniform(.25,1); D=sp*(1-np.exp(-(k+.7)/5))*w*.62; x=P[0]+np.cos(th)*D; y=P[1]+np.sin(th)*D+w*.0009*k*k; b=np.exp(-k/5)*R.uniform(.5,1); le=2+w*.03*np.exp(-k/3)
                if b<.02 or not(0<x<w and 0<y<w): continue
                R0=int(le*3+4); x0,x1,y0,y1=max(0,int(x)-R0),min(w,int(x)+R0),max(0,int(y)-R0),min(w,int(y)+R0); X=s.xx[y0:y1,x0:x1]-x; Y=s.yy[y0:y1,x0:x1]-y; ux,uy=np.cos(th),np.sin(th); gl[y0:y1,x0:x1]+=(b*3.2*np.exp(-((X*ux+Y*uy)/le)**2-((X*-uy+Y*ux)/max(w*.0024,.6))**2))[...,None]*C(.4,.85,1)
        o=np.clip(o,0,1)*(1-m)+np.clip(L,0,1)*m; gl=gl+.45*blur(gl,w*.009)+.18*blur(gl,w*.035); return 1-(1-np.clip(o,0,1))*(1-np.clip(enc(tone(gl)),0,.985))
if __name__=='__main__':
    size=int(sys.argv[2]); c=I2(sys.argv[1],size)
    if len(sys.argv)>4: fs=[int(x) for x in sys.argv[4].split(',')]; im=[c.out(f) for f in fs]; save(np.concatenate([np.concatenate(im[i:i+6],1) for i in range(0,len(im),6)],0),sys.argv[3]); sys.exit()
    from multiprocessing import Pool; import subprocess; os.makedirs('frames_icon',exist_ok=True); os.makedirs('out/icon',exist_ok=True)
    def one(f): save(c.out(f),f'frames_icon/{f:03d}.png')
    with Pool(3) as p: p.map(one,range(N))
    for q in(100,95,90,85,80,72):
        subprocess.run([os.environ.get('GIFSKI','gifski'),'--fps','20','--quality',str(q),'--quiet','--width',str(size),'--height',str(size),'-o','out/icon/server-icon-animated.gif',*sorted(glob.glob('frames_icon/*.png'))],check=True); mb=os.path.getsize('out/icon/server-icon-animated.gif')/1e6; print(q,round(mb,2),flush=True)
        if mb<8.2: break
