"""The kit's background, as approved: black leather print, ghost lettering, the H drawn huge in broken hairlines, a drafting grid.
layers() builds the parts for any size; mix() puts them together, so an animation can move light along the lines."""
from tex import *
def layers(w,h,k=None,ghost=1.0,rows=4,rh=None,hw=1.43,cx=.5,cy=.488,grid=((.66,.80),(.60,.14)),seed=0,gfade=(.10,.34),gtop=.035,ember=1.0,gx=-.045):
    k=k or min(h/1080,w/1920) if w>=h else (k or w/1080); yy,xx=np.mgrid[0:h,0:w].astype('f'); u,v=xx/w,yy/h; D={'w':w,'h':h,'k':k}
    wear=worn(h,w,21+seed,3.2); lea=leather(h,w,31+seed,max(k,.55)); o=np.zeros((h,w,3),'f')+C(.034,.037,.043); o+=((wear-.45)*.060)[...,None]*C(.9,1,1.15)
    gm=np.clip(1.15-np.hypot((u-.02)/.62,(v-.05)/.95),0,1)**1.1+.75*np.clip(1-np.hypot((u-1.0)/.45,(v-1.0)/.8),0,1); o+=(lea*.021*(.22+gm))[...,None]; o+=(gm*.046)[...,None]*C(.85,.97,1.12)
    o+=(np.clip(v-.60,0,1)**1.7*np.clip(1-np.abs(u-.80)/.75,0,1)*(.55+.9*wear)*.95*ember)[...,None]*C(.012,.125,.31); o+=(scratches(h,w,70,71+seed,k=k)*.13)[...,None]*C(.8,.95,1.1); o+=(speckle(h,w,72+seed,k=k)*.20)[...,None]; D['base']=o
    D['rows']=[]
    if ghost:
        t=text('HARDPVP','black-wide-italic',1,.02); R=(rh or .128)*h; f=np.clip(1-(u-gfade[0])/gfade[1],0,1)**.8; tone_=(C(.060,.150,.275)*(.8+.35*lea[...,None].clip(-1,1.5)))*ghost
        for i in range(rows):
            g=place(t,0,0,h=R); b=g.bounds; g=A.translate(g,-b[0]+gx*w-(i*R*1.16*SL),gtop*h+R/2+i*R*1.16); D['rows'].append((erode(rast(h,w,g)*((.85,1,.75,.40)+(.25,.15))[i],h,w,41+seed,.55)*f)[...,None]*tone_)
    m=mark(); near=smooth(np.hypot((u-cx)/.5,(v-cy)/.5),.35,1.05); L=0
    for sc,al,wd in((1.0,1.0,2.2),(1.172,.42,1.3)):
        a=rast(h,w,lines=outline(place(m,cx*w,cy*h,w=hw*sc*w)),width=wd*k); L=L+erode(a,h,w,51+seed,.6)*(.45+.55*near)*al
        if sc==1.0: D['raw']=a
    D['L']=L; p=np.array(list(polys(place(m,cx*w,cy*h,w=hw*w))[0].exterior.coords)[:-1]); q=np.roll(p,-1,0); seg=np.hypot(*(q-p).T); cum=np.r_[0,np.cumsum(seg)]; best=np.full((h,w),1e9,'f'); arc=np.zeros((h,w),'f')
    for i in range(len(p)):
        d=(q[i]-p[i])/seg[i]; t=np.clip((xx-p[i,0])*d[0]+(yy-p[i,1])*d[1],0,seg[i]); r=np.hypot(xx-p[i,0]-t*d[0],yy-p[i,1]-t*d[1]); W=r<best; best[W]=r[W]; arc[W]=(cum[i]+t)[W]
    n=int(np.argmin(np.hypot(p[:,0]-(cx+.067*hw)*w,p[:,1]-(cy*h+.006*hw*w)))); a=((arc-cum[n])%cum[-1])/w; D['run']=np.minimum(a,cum[-1]/w-a); D['dist']=best    # distance along the outline from the notch, in widths
    st=max(int(27*k),9); gr=((xx.astype(int)%st)<max(1,int(k)))|((yy.astype(int)%st)<max(1,int(k))); D['grid']=(gr*smooth(fbm(h,w,7,3,61+seed),.52,.72)*(np.clip(1-np.hypot((u-grid[0][0])/.26,(v-grid[0][1])/.30),0,1)+.7*np.clip(1-np.hypot((u-grid[1][0])/.2,(v-grid[1][1])/.22),0,1))*.105)[...,None]*C(.55,.85,1.15)
    d=np.hypot((u-.5)*1.1,(v-.5)); D['vig']=1-.35*np.clip(d-.30,0,1); return D
def mix(D,line=1.0,ghost=1.0,grid=1.0,lift=1.0,noise=.0085,seed=5,add=None):
    o=D['base']*lift
    for i,g in enumerate(D['rows']): o=o+g*(ghost if np.isscalar(ghost) else ghost[i])
    o=o+(D['L']*line)[...,None]*C(.13,.42,.74)+D['grid']*grid
    if add is not None: o=o+add
    o=o*D['vig'][...,None]
    if noise: o=o+grain(o.shape,noise,seed)
    return np.clip(o,0,1)
if __name__=='__main__':
    import sys
    for n,w,h,kw in(('wide',1920,1080,{}),('info',1920,600,INFO:=dict(k=.80,rh=.165,rows=4,gtop=.05)),('infor',1920,600,dict(k=.80,rh=.165,ghost=.55)),('sq',1024,1024,dict(k=.95,hw=1.75,rh=.092,rows=4)),('tall',1080,1920,dict(k=1.0,hw=2.35,rh=.058,rows=5,gfade=(.2,.6)))):
        if len(sys.argv)>1 and n not in sys.argv[1:]: continue
        bgsave(mix(layers(w,h,**kw)),f'bg/l_{n}.png')
