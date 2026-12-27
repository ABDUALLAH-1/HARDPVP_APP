"""Transparent 3D pieces: the logos, titles in steel, icons in the logo gradient. Everything else is laid on the leather in 2D."""
from kit import *; from infolist import INFO, BOTS; import icons, grade as gr
from PIL import Image
def title_geo(lines,cap=1.0,track=.0):
    """one or two lines, the second stepped back along the lean, like HARD over PVP"""
    gs=[text(l,'black-wide-italic',cap/.7,track) for l in lines]; ch=[g.bounds for g in gs]
    if len(gs)==1: return gs[0]
    lead=cap*1.17; x0=min(b[0] for b in ch); out=[]
    out.append(A.translate(gs[0],lead*.30-ch[0][0],lead)); out.append(A.translate(gs[1],-ch[1][0],0)); return unary_union(out)
def lights(ph=.12):
    card((0,-14,5),(0,0,0),26,18,1.15,(.86,.95,1),bands=1.5,base=.30,soft=.10,phase=ph)
    area((0,-3,11),(0,0,0),12,900,(.7,.9,1),sy=2); area((-10,-3,3),(0,0,0),2,700,(.5,.8,1),sy=9); area((10,-2,-3),(0,0,0),2,700,(.05,.35,1),sy=9); area((0,-14,-3),(0,0,0),10,120,(.6,.8,1))
def rig(scale,ph=.12,k=1.0,cam=(-6,-29,-4.5),aim=(0,0,0)):
    card((0,-16,6),aim,36,20,1.25*k,(.90,.96,1),bands=1.4,base=.34,soft=.12,phase=ph); area((9,-6,12),aim,7,2300*k,(.88,.95,1)); area((-12,-3,3),aim,2,650*k,(.45,.75,1),sy=10); area((10,-2,-5),aim,2,500*k,(.06,.32,1),sy=9)
    c=camera(tuple(a+b for a,b in zip(cam,aim)),aim,50); c.data.type='ORTHO'; c.data.ortho_scale=scale; return c
def steel(b): return brand_metal(b[1]-.3,b[3],1,(.34,.52,.80,1),(.95,.98,1,1),name='steel',rough=.2,glow=.10)
def title(lines,x,z,maxw,cap1=2.3,cap2=1.45,depth=.5,align='l'):
    g=title_geo(lines,cap1 if len(lines)==1 else cap2); b=g.bounds; s=min(1,maxw/(b[2]-b[0])); g=A.scale(A.translate(g,-b[0] if align=='l' else -(b[0]+b[2])/2,-(b[1]+b[3])/2),s,s,origin=(0,0)); b=g.bounds
    o=solid(g,depth,.034,steel(b),seg=3); o.location=(x,0,z); return o
def shoot(path):
    render(path+'.exr'); a=load(path+'.exr'); os.remove(path+'.exr'); to_rgba(a).save(path+'.png'); print('DONE',path.split('/')[-1],flush=True)
def to_rgba(a):
    rgb=a[...,:3]/np.maximum(a[...,3:],1e-4); o=gr.enc(gr.tone(rgb*1.12)); o=o*.65+.35*o*o*(3-2*o)*1.06; return Image.fromarray((np.concatenate([np.clip(o,0,1),np.clip(a[...,3:],0,1)],-1)*255+.5).astype('u1'),'RGBA')
def claim(n,d='el/'):
    os.makedirs(os.path.dirname(d+n),exist_ok=True)
    try: os.close(os.open(d+n+'.lock',os.O_CREAT|os.O_EXCL)); return os.getcwd()+'/'+d+n
    except FileExistsError: return None
if __name__=='__main__':
    only=sys.argv[1:]; ok=lambda n: not only or any(n.startswith(x) for x in only); TH=int(os.environ.get('TH','2'))
    for n,W,H,o in(('mark',2048,1300,10.8),('wordmark',2560,1150,10.9)):
        if ok('logo/'+n) and (p:=claim(f'logo/{n}-3d','out/')):
            sc=reset(W,H,24,True); fast(TH); lights(.12)
            if n=='mark': icon3d('mark',9.4,(0,0,0),0,1.2,.13,.17,.22)
            else: word3d(9.4,.7,.055,0,.17,.16)
            c=camera((-7,-29,-5),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=o; shoot(p)
    for i,(k,ic,l) in enumerate(INFO):
        n=f'info/{i+1:02d}-{k}'
        if ok(n) and (p:=claim(n)):
            sc=reset(1920,600,14,True); fast(TH); rig(16.0,(i*37%100)/100); title(l,-6.55,0,8.7); icon3d(ic,3.3,(4.95,0,0),0,.62,.05,.17,.22); shoot(p)
    for i,(b,ic) in enumerate(BOTS):
        n=f'bots/{i+1:02d}-{b}'
        if ok(n) and (p:=claim(n)):
            sc=reset(1024,1024,14,True); fast(TH); rig(10,(i*37%100)/100); icon3d(ic,{'mark':6.9,'ticket':6.6,'swords':6.1,'terminal':6.0}.get(ic,5.8),(0,0,0),0,1.05,.085,.17,.22); shoot(p)
    T=[('text/welcome',['WELCOME'],1400,340,1),('text/join',['JOIN THE FIGHT'],1500,240,1),('text/fight-night',['FIGHT','NIGHT'],1200,640,0),('text/find',['FIND YOUR','FIGHT'],1100,520,0),('text/soon',['STARTING','SOON'],1400,620,0),('text/1v1',['1V1'],760,340,1),('text/3v3',['3V3'],760,340,1)]
    for n,l,w,h,one in T:
        if ok(n) and (p:=claim(n)):
            sc=reset(w,h,16,True); fast(TH); rig(16*w/1920*(1.0),.3); m=16*w/1920*.92; title(l,0,0,m,cap1=16*h/1920*.62,cap2=16*h/1920*.36,align='c'); shoot(p)
    if ok('text/2v2') and (p:=claim('text/2v2')):
        sc=reset(760,340,16,True); fast(TH); rig(16*760/1920,.3); g=title_geo(['2V2'],1.75); b=g.bounds; g=A.translate(g,-(b[0]+b[2])/2,-(b[1]+b[3])/2); b=g.bounds; solid(g,.5,.034,brand_metal(b[0],b[2],0,name='b',rough=.17,glow=.22),seg=3); shoot(p)
    for n,ang,c0,c1 in(('text/star-l',180,DEEP,(.05,.42,.8,1)),('text/star-r',0,(.05,.42,.8,1),ICE)):
        if ok(n) and (p:=claim(n)):
            sc=reset(700,700,16,True); fast(TH); rig(6.2,.4); solid(A.rotate(fit(STAR,w=5),ang,origin=(0,0)),.8,.08,brand_metal(-2.5,2.5,0,c0,c1,name='s',rough=.17,glow=.22),seg=3); shoot(p)
