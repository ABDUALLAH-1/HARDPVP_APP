"""Put the transparent 3D pieces on the leather background."""
from leather import *; from mocklogo import put, cut
KW=dict(info=dict(k=.80,rh=.165,gtop=.05,ghost=.90),sq=dict(k=.95,hw=1.75,rh=.092),tall=dict(k=1.0,hw=3.0,rh=.058,rows=5,gfade=(.2,.6)),post=dict(k=1.0,hw=2.2,rh=.075,rows=4,gfade=(.15,.5)))
def rgba(p): return Image.open(p).convert('RGBA')
def shadow(bg,a,dx=-.010,dy=.018,s=.85):
    h,w=bg.shape[:2]; o=0; L=max(h,w*.45)
    for t,b in((.35,.004),(1,.011),(2.1,.026)): o=np.maximum(o,np.roll(np.roll(G(a,b*L),int(dy*L*t*1.4),0),int(dx*L*t*1.4),1)*(1.05-.22*t))
    return bg*(1-np.clip(o*s,0,.93))[...,None]
def over(bg,im,glow=.10,s=.85):
    q=np.asarray(im).astype('f')/255; a=q[...,3]; o=shadow(bg,a,s=s)
    if glow: L=max(bg.shape[0],bg.shape[1]*.45); o=o+(G(a,.07*L)*(1-a)*glow)[...,None]*C(.06,.30,.70)
    return np.clip(o*(1-a[...,None])+q[...,:3]*a[...,None],0,1)
def info(names,d='el/info/',out='out/info/'):
    os.makedirs(out,exist_ok=True); V=[mix(layers(1920,600,seed=s,**KW['info'])) for s in(0,)]
    for i,n in names: save(over(V[i%len(V)],rgba(d+n+'.png')),out+n+'.png',optimize=True)
def bots(names,d='el/bots/',out='out/bots/'):
    os.makedirs(out,exist_ok=True); b=mix(layers(1024,1024,**KW['sq']))
    for n in names: save(over(b,rgba(d+n+'.png')),out+n+'.png',optimize=True)
import os,sys,glob
