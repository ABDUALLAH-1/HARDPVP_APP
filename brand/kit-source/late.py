"""Stills that come after the main queue: server banner, transparent 3D logos."""
from scenes import *; from emoji import lights, finish_alpha;
def claim(n):
    os.makedirs('out/'+os.path.dirname(n),exist_ok=True)
    try: os.close(os.open('out/'+n+'.lock',os.O_CREAT|os.O_EXCL)); return True
    except FileExistsError: return False
JOBS['banner/banner-still']=(lambda: hero_still(),1920,1080,24,{})
def hero_still():
    L=list(word3d(z=2.12,glow=.06,rough=.17,bevel=.05,width=8.2)); plane(40,concrete(bump=.05)); hall(rows=4,half=7.2,h=10,power=.16,z0=2.5,gap=3.6)
    card((0,-13,4.8),(0,0,2),26,10,2.6,(.92,.98,1),bands=2.0,base=.16,soft=.06,phase=.12); area((-3.5,-3,8.5),(0,0,2),4,800,(.85,.95,1)); area((0,-.2,8.5),(0,-.2,0),10,500,(.85,.95,1),sy=1.4); area((0,2.4,6.8),(0,0,2),7,1300,(.3,.7,1),sy=.8); area((8,1.5,3),(0,0,2),.8,500,(.7,.92,1),sy=5)
    glowplane((0,17,3),24,13,1.0,(.03,.22,.95,1),2.4); camera((0,-11.2,1.0),(0,0,1.86),44); return L
if claim('banner/banner-still'): run('banner/banner-still')
for n,W,H,o in(('mark',2048,1300,10.2),('wordmark',2560,1150,10.3)):
    if claim(f'logo/{n}-3d'):
        sc=reset(W,H,24,True); fast(2); lights(.12)
        if n=='mark': markobj(9.4,(0,0,0),0,1.2,.13,.22,.17)
        else: word3d(9.4,.7,.055,0,.17,.16)
        c=camera((0,-30,0) if n=='x' else (-7,-29,-5),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=o+.6; p=os.getcwd()+f'/out/logo/{n}-3d'; render(p+'.exr'); a=load(p+'.exr'); os.remove(p+'.exr')
        rgb=a[...,:3]/np.maximum(a[...,3:],1e-4); im=finish(rgb,bloom=0,grain_amt=0,contrast=.35,exposure=1.15,vig=0); Image.fromarray((np.concatenate([im,np.clip(a[...,3:],0,1)],-1)*255+.5).astype('u1'),'RGBA').save(p+'.png',optimize=True); print('DONE',n,flush=True)
