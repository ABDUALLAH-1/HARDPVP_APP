"""Emojis: flat icon, logo gradient, rounded black tile with worn print. Drawn at 512, delivered at 128."""
from tex import *; import icons2, icons, os
from emoji_names import NAMES, TIER
Z=512
def rrect(z,r,p=0): im=Image.new('L',(z*3,z*3)); ImageDraw.Draw(im).rounded_rectangle((p*3,p*3,(z-p)*3-1,(z-p)*3-1),r*3,fill=255); return np.asarray(im.resize((z,z),Image.LANCZOS)).astype('f')/255
MASK=rrect(Z,148,4); yy,xx=np.mgrid[0:Z,0:Z].astype('f'); u,v=xx/Z,yy/Z
def tile(seed):
    s=3+seed%4; wear=worn(Z,Z,500+s,2.4); o=np.zeros((Z,Z,3),'f')+C(.036,.039,.045); o+=((wear-.40)*.115)[...,None]*C(.9,1,1.12); o+=(leather(Z,Z,520+s,1.6)*.010)[...,None]
    o+=(np.clip(1-np.hypot(u-.86,v-.06)/.75,0,1)**2*.085)[...,None]*C(.75,.92,1.08); o+=(scratches(Z,Z,26,540+s,ang=62,spread=22,k=1.6)*.12)[...,None]
    e=np.clip(MASK-np.roll(MASK,5,0),0,1); return np.clip(o+(e*.16)[...,None]*C(.7,.9,1.1),0,1)
TILES=None
c8=lambda s: C(*[int(s[i:i+2],16)/255 for i in(0,2,4)])
def ink(m,c0,c1,seed=0):
    t=np.clip((u-.18)/.64*.62+(1-(v-.18)/.64)*.38,0,1)[...,None]; col=c0*(1-t)+c1*t; fold=smooth((v-.5)+ (u-.5)*SL*1.6,.02,.026)[...,None]; col=col*(1-.13*fold)+.05*(1-fold)*(1-t)*c1
    return np.clip(col*(1+(worn(Z,Z,560+seed%5,5)-.5)[...,None]*.16)+(leather(Z,Z,570,1.4)*.012)[...,None],0,1)
def glyph(g): return rast(Z,Z,A.translate(A.scale(g,1,-1,origin=(0,0)),Z/2,Z/2),SS=4)
def fuse(t,m,col):
    sh=np.maximum(G(np.roll(m,9,0),9)*.75,G(np.roll(m,4,0),3)*.6); o=t*(1-sh*.8)[...,None]+(G(m,34)*(1-m)*.10)[...,None]*C(.08,.42,.85); return o*(1-m[...,None])+col*m[...,None]
SIZE={'mark':.72,'v1':.76,'v2':.76,'v3':.76,'versus':.70,'one':.56,'two':.58,'three':.58,'ticket':.68,'swords':.63,'cross':.52,'check':.60,'bolt':.62,'pin':.62,'crown':.62,'medal':.66,'link':.62,'star':.64,'allies':.66,'boost':.60}
def bars(n):
    w,gp,h=8.6,2.3,82; k=h*SL; T=6*w+5*gp+k; s=.66*Z/T; return [A.scale(A.translate(poly([(i*(w+gp)+k,h),(i*(w+gp)+k+w,h),(i*(w+gp)+w,0),(i*(w+gp),0)]),-T/2,-h/2),s,s,origin=(0,0)) for i in range(6)]
def make(name,key,i):
    t=tile(i); c0,c1=c8('1a78f2'),c8('5de0e6')
    if key in TIER:
        n,a,b=TIER[key]; B=bars(n); off=glyph(MultiPolygon(B[n:])) if n<6 else np.zeros((Z,Z),'f'); t=fuse(t,off,np.zeros((Z,Z,3),'f')+C(.135,.155,.185)); m=glyph(MultiPolygon(B[:n])); o=fuse(t,m,ink(m,c8(a),c8(b),i))
    elif key=='hard':
        m=glyph(icons.get('mark',.72*Z)); full=np.ones((Z,Z),'f'); base=ink(full,c8('0a55d6'),c8('4fd6e4'),i)*(1-.16*v[...,None]); o=fuse(base,m,np.zeros((Z,Z,3),'f')+C(1,1,1)*(.99-.07*v[...,None]))
    else: m=glyph(icons.get(key,SIZE.get(key,.60)*Z)); o=fuse(t,m,ink(m,c0,c1,i))
    pm=np.concatenate([np.clip(o,0,1)*MASK[...,None],MASK[...,None]],-1); out=[]
    for z in(512,128):
        q=np.stack([np.asarray(Image.fromarray(pm[...,c]).resize((z,z),Image.LANCZOS)) for c in range(4)],-1) if z<Z else pm; al=np.clip(q[...,3:],0,1); rgb=np.where(al>.004,q[...,:3]/np.maximum(al,.004),0)
        if z==128: rgb=rgb+.45*(rgb-np.stack([G(rgb[...,c],.8) for c in range(3)],-1))*(al>.98)
        out.append(Image.fromarray((np.clip(np.concatenate([rgb,al],-1),0,1)*255+.5).astype('u1'),'RGBA'))
    os.makedirs('out/emojis',exist_ok=True); os.makedirs('out/emojis-512',exist_ok=True); out[1].save(f'out/emojis/{name}.png',optimize=True); out[0].save(f'out/emojis-512/{name}.png')
if __name__=='__main__':
    import sys; from multiprocessing import Pool
    J=[(n,k,i) for i,(n,k) in enumerate(NAMES) if len(sys.argv)<2 or n in sys.argv[1:]]
    with Pool(2) as p: p.starmap(make,J)
    print(len(J))
