from iconrender import *
import iconcomp
sc,L,p=build(1024,20,2); sc.render.use_motion_blur=False; sc.frame_set(0); d=os.getcwd()+'/out/icon/'; render(d+'s.exr'); mask(L,d+'sm.exr')
a=np.nan_to_num(load(d+'s.exr')); m=1-load(d+'sm.exr')[...,3:]*.92; a=a[...,:3]+rays(1024,1024,(.95,-.3),122,32,1)*(.45+.9*fbm(1024,1024,3.2,5,11)[...,None])*np.array([.30,.68,1.])*.34*m+dust(1024,1024,34,1)*.3*m
save(finish(a,bloom=.5,grain_amt=.008,contrast=.45,exposure=1.05,vig=.3),d+'server-icon-still.png',optimize=True)
for f in('s.exr','sm.exr','000.exr','m000.exr'):
    if os.path.exists(d+f): os.remove(d+f)
