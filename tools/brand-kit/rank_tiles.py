"""The app's ranks (Bronze I to HARDINET, and unranked) as rounded emojis and as transparent role icons."""
from tiles import *; import glob
GLOW={'bronze':'e08f55','silver':'cbd5de','gold':'ffc83d','platinum':'34bf95','diamond':'8b4df2','master':'e32645','hardinet':'2c9ad2','unranked':'93a0ad'}
def premul(f): a=np.asarray(Image.open(f).convert('RGBA')).astype('f')/255; return np.concatenate([a[...,:3]*a[...,3:],a[...,3:]],-1)
def size(p,z): return np.stack([np.asarray(Image.fromarray(p[...,c]).resize((z,z),Image.LANCZOS)) for c in range(4)],-1)
def write(p,f,z,crisp=.45):
    q=size(p,z); al=np.clip(q[...,3:],0,1); rgb=np.where(al>.004,q[...,:3]/np.maximum(al,.004),0)
    if z==128: rgb=rgb+crisp*(rgb-np.stack([G(rgb[...,c],.8) for c in range(3)],-1))*(al>.98)
    os.makedirs(os.path.dirname(f),exist_ok=True); Image.fromarray((np.clip(np.concatenate([rgb,al],-1),0,1)*255+.5).astype('u1'),'RGBA').save(f,optimize=True)
def crop(p,pad):
    """Square cut around the drawing, so every icon fills its picture."""
    y,x=np.where(p[...,3]>.02); w=int(max(np.ptp(x),np.ptp(y))*(1+2*pad)); cx,cy=(x.min()+x.max())//2,(y.min()+y.max())//2; b=np.pad(p,((w,w),(w,w),(0,0))); return b[cy+w-w//2:cy+w-w//2+w,cx+w-w//2:cx+w-w//2+w]
for i,f in enumerate(sorted(glob.glob('out/ranks-1024/*.png'))):
    n=os.path.basename(f)[:-4]; p=premul(f); write(crop(p,.02),f'out/roles/{n}.png',128)
    g=size(crop(p,.115),Z); m=np.clip(g[...,3],0,1); c=c8(GLOW[n.split('_')[1]]); t=tile(i)
    sh=np.maximum(G(np.roll(m,9,0),9)*.75,G(np.roll(m,4,0),3)*.6); t=t*(1-sh*.6)[...,None]+(G(m,46)*.30+G(m,7)*.34)[...,None]*c
    o=t*(1-m[...,None])+np.clip(g[...,:3],0,1); q=np.concatenate([np.clip(o,0,1)*MASK[...,None],MASK[...,None]],-1)
    write(q,f'out/emojis/{n}.png',128); write(q,f'out/emojis-512/{n}.png',512)
