from kit import *; from banner import hero; from info import title_geo; from emoji import shard2; import icons, infograde
from grade import *
def words(lines,cap,x,z,y=0,align='c',yaw=0,color='steel',depth=.42,maxw=None,font=None):
    g=title_geo(lines,cap); b=g.bounds; s=min(1,maxw/(b[2]-b[0])) if maxw else 1
    g=A.scale(A.translate(g,-(b[0]+b[2])/2,-(b[1]+b[3])/2),s,s,origin=(0,0)); b=g.bounds
    m=brand_metal(b[1]-.3,b[3],1,(.30,.50,.80,1),(.95,.98,1,1),name='steel',rough=.2,glow=.05) if color=='steel' else brand_metal(b[0],b[2],0,name='bm',rough=.18,glow=.18)
    o=solid(g,depth,.035*max(cap/1.5,.35),m,seg=3); o.location=(x-(b[0] if align=='l' else 0),y,z); o.rotation_euler=(math.pi/2,0,math.radians(yaw)); return o
def key(tx=0,w=26,phase=.12,k=1.0,base=.2,bands=2.0,ztop=8.5,side=1.0,cz=4.8,ch=10):
    card((tx,-13,cz),(tx,0,2 if ch<12 else cz*.8),w,ch,2.4*k,(.92,.98,1),bands=bands,base=base,soft=.06,phase=phase)
    area((tx-3.5,-3,ztop),(tx,0,2),4,700*k,(.85,.95,1)); area((tx,-.2,ztop),(tx,-.2,0),12,700*k,(.85,.95,1),sy=1.5)
    area((tx,2.5,ztop-1.7),(tx,0,2),7,1300*k,(.3,.7,1),sy=.8)
    if side: area((tx+8,1.5,3),(tx,0,2),.8,500*k*side,(.7,.92,1),sy=5)
def room(half=7.2,h=10,strip=.16,rows=4,gx=0,gz=3,gs=.9,gw=24,gh=13,z0=2.5,gap=3.6):
    plane(60,concrete(bump=.05)); hall(rows=rows,half=half,h=h,power=strip,z0=z0,gap=gap); glowplane((gx,17,gz),gw,gh,gs,(.03,.22,.95,1),2.4)
def markobj(w,loc,yaw=0,depth=1.0,bevel=.09,glow=.10,rough=.16,pitch=0): return icon3d('mark',w,loc,yaw,depth,bevel,rough,glow,pitch)[0]
JOBS={}
def job(name,w,h,spp=22,**g):
    def d(f): JOBS[name]=(f,w,h,spp,g); return f
    return d
# --- bots, server icon still
BOTS=[('hardpvp','mark'),('matchmaking','swords'),('results','trophy'),('leaderboard','podium'),('levels','levelup'),('welcome','door'),('tickets','ticket'),('moderation','gavel'),('security','lock'),('logs','terminal'),('verify','check'),('giveaways','gift'),('events','calendar'),('voice','mic'),('music','note')]
def bot(ic,i):
    def f():
        room(half=4.6,h=9,strip=.22,rows=4,gz=3.1,gs=1.25,gw=17,gh=13,z0=2.2,gap=3.2); key(phase=(i*37%100)/100,base=.26,k=.95)
        W={'mark':5.0,'swords':4.4,'ticket':4.9,'note':3.9,'lock':3.9,'trophy':4.1,'mic':4.0,'check':4.5,'levelup':4.0}.get(ic,4.2)
        L,g,p=icon3d(ic,W,(0,0,2.62),-14 if ic!='mark' else 0,.8,.07,.17,.20); camera((0,-13,2.0),(0,0,2.45),64); return L
    return f
for i,(n,ic) in enumerate(BOTS): JOBS[f'bots/{i+1:02d}-{n}']=(bot(ic,i),1024,1024,20,dict(shaft=.38,origin=(.95,-.3)))
@job('welcome/welcome-background',2048,1000)
def _():
    room(half=8.2,strip=.16,gx=-3.6,gs=.8); key(base=.24,phase=.4)
    T=shard2(4.5,1.05); R=lambda r: Point(0,0).buffer(r,quad_segs=48); at=(-3.75,0,2.35); L=[]
    for g,d,bv,m,y in((T.difference(R(1.6)),.5,.05,brand_metal(-2.2,2.2,0,(.002,.005,.014,1),(.002,.008,.018,1),name='tile',rough=.4,scale=1.2),0),(T.difference(T.buffer(-.13,join_style=2)),.12,.03,brand_metal(-2.2,2.2,0,name='rim',rough=.17,glow=.35),-.26),(R(1.74).difference(R(1.6)),.2,.04,brand_metal(-1.7,1.7,0,name='ring',rough=.17,glow=.35),-.28),(R(1.62),.1,0,metal((.002,.006,.02,1),.35),.12)):
        o=solid(g,d,bv,m,seg=3 if bv else 1); o.location=(at[0],y,at[2]); L.append(o)
    t=words(['WELCOME'],1.5,2.25,2.95,maxw=6.9); camera((0,-13.6,1.5),(0,0,2.18),37.5); return L+[t]
@job('invite/invite-banner',1920,1080,24)
def _():
    L=list(word3d(z=2.75,glow=.06,rough=.17,bevel=.05,width=8.4)); room(half=7.4,gz=3.4,gs=1.0); key(phase=.12)
    t=words(['JOIN THE FIGHT'],.52,-.05,.62,y=-.3,depth=.2); camera((0,-11.2,1.3),(0,0,2.15),42); return L+[t]
@job('invite/invite-splash',1920,1080,24)
def _():
    L=list(word3d(z=5.24,x=.08,glow=.14,rough=.17,bevel=.032,width=3.8)); room(half=7.6,h=12,strip=.2,gz=2.8,gs=.8); key(phase=.12,ztop=10,cz=7,ch=16)
    for sd,yw in((-1,24),(1,-24)):
        g=fit(STAR,w=3.6); g=g if sd>0 else A.rotate(g,180,origin=(0,0)); m=brand_metal(-1.8,1.8,0,DEEP if sd<0 else (.05,.35,.7,1),(.05,.35,.75,1) if sd<0 else ICE,name='st',rough=.17,glow=.2); o=solid(g,.7,.07,m,seg=3); o.location=(sd*4.75,.4,2.1); o.rotation_euler=(math.pi/2,0,math.radians(yw)); L.append(o)
    camera((0,-12.2,1.5),(0,0,3.05),40); return L
# --- seven extras
@job('extra/1-x-header',3000,1000,18)
def _():
    L=list(word3d(x=2.6,z=2.35,glow=.06,rough=.17,bevel=.05,width=7.6)); room(half=9.6,gx=2.6,gz=3.2,gs=.95,z0=2.2); key(tx=1.5,w=32,phase=.2,bands=2.4); camera((0,-15.4,1.3),(0,0,2.25),39); return L
@job('extra/2-youtube-banner',2560,1440,18)
def _():
    L=list(word3d(z=3.0,glow=.08,rough=.17,bevel=.045,width=5.2)); room(half=8.6,h=14,gz=3.4,gs=1.15,rows=5); key(phase=.12,side=0); camera((0,-14.5,2.2),(0,0,3.0),33); return L
@job('extra/3-story',1080,1920,20)
def _():
    L=list(word3d(z=7.6,glow=.12,rough=.17,bevel=.045,width=4.7)); room(half=4.7,h=15,strip=.2,gz=4.2,gs=.95,gw=18,gh=18,z0=2.0); key(phase=.12,ztop=12,cz=8,ch=18,side=.5)
    for i,(t,z) in enumerate((('1V1',5.15),('2V2',3.3),('3V3',1.45))): L.append(words([t],1.32,(1-i)*.5,z,color='steel' if i!=1 else 'brand',maxw=3.6))
    camera((0,-14.5,2.6),(0,0,4.55),57); return L
@job('extra/4-feed-post',1080,1350,20)
def _():
    L=markobj(4.9,(0.1,.6,4.35),-16,1.1,.09,.14); room(half=4.7,h=12,strip=.2,gz=4,gs=.95,gw=18,gh=15,z0=2.0); key(phase=.7,base=.24,ztop=10,cz=6,ch=14,side=.5)
    L.append(words(['FIND YOUR','FIGHT'],1.0,0,1.35,y=-.4,maxw=5.6)); camera((0,-13.4,2.0),(0,0,2.9),55); return L
@job('extra/5-event-cover',1600,640,22)
def _():
    L=[words(['FIGHT','NIGHT'],1.62,-2.9,2.2,maxw=7)]; room(half=8.6,gx=3.6,gs=1.0); key(base=.24,phase=.55,w=30)
    for i,(x,z,s,a) in enumerate(((3.55,1.75,2.3,180),(5.35,2.95,2.7,0))):
        g=A.rotate(fit(STAR,w=s),a,origin=(0,0)); o=solid(g,.55,.05,brand_metal(-s/2,s/2,0,*((DEEP,(.05,.42,.8,1)) if i==0 else ((.05,.42,.8,1),ICE)),name='st',rough=.17,glow=.2),seg=3); o.location=(x,.2-i*.3,z); o.rotation_euler=(math.pi/2,0,math.radians(-14)); L.append(o)
    camera((0,-15.0,1.3),(0,0,2.15),39); return L
@job('extra/6-wallpaper',3840,2160,14)
def _():
    L=markobj(4.6,(0,0,2.5),0,1.0,.08,.08); room(half=8.4,h=12,gz=3.2,gs=.95,rows=5); key(phase=.12); camera((0,-13.6,1.4),(0,0,2.55),40); return L
@job('extra/7-stream-screen',1920,1080,20)
def _():
    L=[words(['STARTING','SOON'],1.25,0,1.9,maxw=7.4)]+list(word3d(z=4.12,x=.1,y=.2,glow=.12,rough=.17,bevel=.025,depth=.35,width=2.9)); room(half=7.4,gz=3.0,gs=.9); key(phase=.3,base=.24,cz=5.5,ch=13); camera((0,-11.2,1.3),(0,0,2.12),41); return L
@job('discord/profile-banner',1360,480,22)
def _():
    L=list(word3d(x=1.7,z=2.35,glow=.06,rough=.17,bevel=.05,width=6.6)); room(half=8.6,gx=1.7,gz=3.2,gs=.95,z0=2.2); key(tx=1,w=30,phase=.2,bands=2.4); camera((0,-15.0,1.3),(0,0,2.25),41); return L
def run(name,scale=1.0,spp=None,threads=2,outdir='out',keep=False):
    f,w,h,s,g=JOBS[name]; sc=reset(int(w*scale),int(h*scale),spp or max(9,int(s*.6))); fast(threads,ad=.05); L=f(); p=os.getcwd()+f'/{outdir}/{name}'; os.makedirs(os.path.dirname(p),exist_ok=True)
    render(p+'.exr'); mask(L,p+'_m.exr'); a=load(p+'.exr'); m=1-load(p+'_m.exr')[...,3:]*.92
    k=dict(shaft=.42,smoke=.02,origin=(.95,-.32),angle=122,spread=32,seed=1,dn=130); k.update(g); save(finish(atmos(a,mask=m,**k),bloom=.5,grain_amt=.012,contrast=.45,exposure=1.05,vig=.3),p+'.png',optimize=True)
    if not keep: os.remove(p+'.exr'); os.remove(p+'_m.exr')
    print('DONE',name,flush=True)
if __name__=='__main__':
    av=sys.argv[1:]
    if av[0]=='prev':
        for n in JOBS:
            if any(n.startswith(x) for x in av[2:]): run(n,float(av[1]),9,2,'prev')
    else:
        for n in JOBS:
            if len(av)>1 and not any(n.startswith(x) for x in av[1:]): continue
            os.makedirs(os.path.dirname('out/'+n),exist_ok=True)
            try: os.close(os.open('out/'+n+'.lock',os.O_CREAT|os.O_EXCL))
            except FileExistsError: continue
            run(n)
