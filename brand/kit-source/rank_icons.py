"""Rank role icons: the six bars on their own, transparent."""
from tiles import *
os.makedirs('out/roles',exist_ok=True)
for i,n in enumerate(['bronze','silver','gold','platinum','diamond','master','hard']):
    if n=='hard': m=glyph(icons.get('mark',.97*Z)); off=m*0; col=ink(m,c8('1a78f2'),c8('5de0e6'),i)
    else:
        k,a,b=TIER[n]; B=[A.scale(x,1.45,1.45,origin=(0,0)) for x in bars(k)]; m=glyph(MultiPolygon(B[:k])); off=glyph(MultiPolygon(B[k:])) if k<6 else m*0; col=ink(m,c8(a),c8(b),i)
    al=np.clip(m+off*.92,0,1); rgb=col*m[...,None]+C(.24,.27,.32)*(off*(1-m))[...,None]; rgb=rgb/np.maximum(m+off*(1-m),1e-3)[...,None]; pm=np.concatenate([rgb*al[...,None],al[...,None]],-1)
    q=np.stack([np.asarray(Image.fromarray(pm[...,c].astype('f')).resize((128,128),Image.LANCZOS)) for c in range(4)],-1); a_=np.clip(q[...,3:],0,1); Image.fromarray((np.clip(np.concatenate([np.where(a_>.004,q[...,:3]/np.maximum(a_,.004),0),a_],-1),0,1)*255+.5).astype('u1'),'RGBA').save(f'out/roles/hp_{n}.png',optimize=True)
