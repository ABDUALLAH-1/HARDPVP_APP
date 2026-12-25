from kit import *; import icons, time
from PIL import Image
from grade import *
def shard(s=10.0,c=2.9):
    """square with two opposite corners cut on the logo's lean"""
    h=s/2; k=c/SL; return poly([(-h+c,h),(h,h),(h,-h+k),(h-c,-h),(-h,-h),(-h,h-k)])
def shard2(s=10,c=2.35):
    h=s/2; k=c/SL; return poly([(-h+c,h),(h,h),(h,-h+k),(h-c,-h),(-h,-h),(-h,h-k)])
TIER={'bronze':(1,(.42,.13,.035),(.95,.42,.16)),'silver':(2,(.22,.26,.32),(.80,.86,.92)),'gold':(3,(.55,.24,.01),(1,.72,.12)),'platinum':(4,(.02,.28,.28),(.35,.95,.86)),'diamond':(5,(.01,.07,.75),(.16,.45,1)),'master':(6,(.22,.03,.62),(.72,.34,1))}
def bars6(w=7.6,g=2.1,h=80,n=6):
    k=h*SL; return [A.translate(poly([(i*(w+g)+k,h),(i*(w+g)+k+w,h),(i*(w+g)+w,0),(i*(w+g),0)]),-(6*w+5*g+k)/2,-h/2) for i in range(6)]
E0=(.012,.20,.90,1); E1=(.12,.80,.86,1)
def lights(ph=.12):
    card((0,-14,5),(0,0,0),26,18,1.15,(.86,.95,1),bands=1.5,base=.30,soft=.10,phase=ph)
    area((0,-3,11),(0,0,0),12,900,(.7,.9,1),sy=2); area((-10,-3,3),(0,0,0),2,700,(.5,.8,1),sy=9); area((10,-2,-3),(0,0,0),2,700,(.05,.35,1),sy=9); area((0,-14,-3),(0,0,0),10,120,(.6,.8,1))
def make(kind,out,tile=True,size=512,spp=12,threads=2,fillw=None,ph=.12):
    sc=reset(size,size,spp,True,threads); fast(threads,ad=.05); lights(ph)
    if tile:
        t=solid(shard2(9.9),.9,.22,brand_metal(-5,5,0,(.0012,.003,.008,1),(.0012,.005,.011,1),name='tile',rough=.42,scale=1.2) if kind!='hard' else brand_metal(-5,5,0,(.004,.10,.62,1),(.06,.62,.72,1),name='tile',rough=.25,glow=.32),seg=1)
        rim=solid(shard2(9.9).difference(shard2(9.9).buffer(-.30,join_style=2)),.12,.03,brand_metal(-5,5,0,E0,E1,name='rim',rough=.2,glow=.35) if kind!='hard' else metal((.85,.95,1),.2,name='rim',glow=.5)); rim.location=(0,-.46,0)
    y=-.72 if tile else 0
    if kind in TIER:
        n,c0,c1=TIER[kind]; s=(8.3 if tile else 9.6)/94.6; bs=[A.scale(b,s,s,origin=(0,0)) for b in bars6()]
        on=brand_metal(-4,4,0,(*c0,1),(*c1,1),name='on',rough=.2,glow=.38); off=metal((.035,.045,.07) if tile else (.05,.06,.09),.4,name='off')
        for i,b in enumerate(bs):
            o=solid(b,.5 if i<n else .16,.09 if i<n else .05,on if i<n else off); o.location=(0,y+(0 if i<n else .16),0)
    else:
        W=fillw or {'mark':7.9,'v1':7.9,'v2':7.9,'v3':7.9,'crown':7.3,'one':6.4,'two':6.4,'three':6.4,'check':7.2,'cross':6.4,'swords':7.4,'comet':7.6,'ticket':8.0}.get(kind,6.7)
        if not tile: W=9.6
        L,g,p=icon3d('mark' if kind=='hard' else kind,W if kind!='hard' else 7.9,(0,y,0),0,depth=.6,bevel=.11,rough=.18,glow=.40,c0=E0 if kind!='hard' else (.62,.86,1,1),c1=E1 if kind!='hard' else (1,1,1,1),plate=(.003,.012,.04,1))
        if kind in('v1','v2','v3'):
            for q in L: q.scale=(1,1.06,1)
    c=camera((0,-30,0),(0,0,0),50); c.data.type='ORTHO'; c.data.ortho_scale=10.15
    render(out+'.exr'); a=load(out+'.exr'); os.remove(out+'.exr'); return a
def finish_alpha(a,size,exposure=1.15,sharp=.5,contrast=.35):
    rgb=a[...,:3]/np.maximum(a[...,3:],1e-4); o=enc(tone(rgb*exposure)); o=o*(1-contrast)+contrast*o*o*(3-2*o)*1.06; al=np.clip(a[...,3:],0,1)
    pm=np.concatenate([np.clip(o,0,1)*al,al],-1); im=[Image.fromarray(pm[...,i].astype('f')).resize((size,size),Image.LANCZOS) for i in range(4)]; pm=np.stack([np.asarray(i) for i in im],-1)
    al=np.clip(pm[...,3:],0,1); rgb=np.where(al>.003,pm[...,:3]/np.maximum(al,.003),0)
    if sharp: b=np.stack([gaussian_filter(rgb[...,c],.8) for c in range(3)],-1); rgb=rgb+sharp*(rgb-b)*(al>.98)
    return Image.fromarray((np.clip(np.concatenate([rgb,al],-1),0,1)*255+.5).astype('u1'),'RGBA')
EMOJI=[('hp_logo','mark'),('hp_star','comet'),('hp_crown','crown'),('hp_trophy','trophy'),('hp_swords','swords'),('hp_kill','skull'),('hp_1v1','v1'),('hp_2v2','v2'),('hp_3v3','v3'),('hp_1','one'),('hp_2','two'),('hp_3','three'),
('hp_bronze','bronze'),('hp_silver','silver'),('hp_gold','gold'),('hp_platinum','platinum'),('hp_diamond','diamond'),('hp_master','master'),('hp_hard','hard'),
('hp_map','map'),('hp_mic','mic'),('hp_support','headset'),('hp_ticket','ticket'),('hp_rules','rules'),('hp_staff','shield'),('hp_gift','gift'),('hp_alert','alert'),('hp_settings','gear'),('hp_yes','check'),('hp_no','cross')]

if __name__=='__main__':
    d=os.getcwd()+'/out/'; os.makedirs(d+'emoji',exist_ok=True); os.makedirs(d+'roles',exist_ok=True); os.makedirs(d+'emoji512',exist_ok=True)
    for i,(n,k) in enumerate(EMOJI):
        for tile,sub in((True,'emoji'),)+(((False,'roles'),) if 12<=i<=18 else ()):
            f=d+sub+'/'+n+'.png'
            if os.path.exists(f): continue
            open(f,'w').close(); kk='mark' if k=='hard' and not tile else k
            a=make(kk,d+sub+'/'+n,tile,ph=.12); finish_alpha(a,128).save(f,optimize=True); finish_alpha(a,512,sharp=0).save(d+'emoji512/'+n+('' if tile else '_role')+'.png'); print('DONE',f,flush=True)
