"""Server icon. lit = resting pose, dark = powered down, then the frames where the impact spins it once."""
from scenes import *; import json
from bpy_extras.object_utils import world_to_camera_view as w2c
N=80; HIT=44; END=79
def theta(f):
    if f<=HIT: return 0.0
    u=min((f-HIT)/(END-HIT),1); return 360*(1-(1-u)**3.0)
def build(size,spp,threads=2,dark=False):
    sc=reset(size,size,spp); fast(threads,ad=.05); room(half=4.9,h=9,strip=.17 if not dark else .05,rows=3,gz=2.9,gs=1.15 if not dark else .20,gw=16,gh=12,z0=2.4,gap=3.4)
    key(phase=.12,base=.34 if not dark else .10,k=1.12 if not dark else .13); L=markobj(5.15,(0,0,2.55),0,1.1,.10,.21 if not dark else .012); p=L[0].parent
    if not dark:
        fl=area((0,-6,6.2),(0,0,2.5),6,0,(.35,.75,1)); fb=area((0,3.0,4.6),(0,0,2.5),5,0,(.2,.6,1),sy=1.2)
        for f in range(-1,N+2):
            p.rotation_euler[2]=math.radians(-theta(f)); p.keyframe_insert('rotation_euler',index=2,frame=f); e=math.exp(-(f-HIT)/3.2) if f>=HIT else 0
            for l,k in((fl,900),(fb,2600)): l.data.energy=k*e; l.data.keyframe_insert('energy',frame=f)
        sc.render.use_motion_blur=True; sc.render.motion_blur_shutter=.4
    c=camera((0,-13,2.2),(0,0,2.5),66); sc.frame_set(0); bpy.context.view_layer.update()
    g=icons.get('mark',5.15); pts=[]
    for x,y in list(polys(g)[0].exterior.coords)[:-1]: v=w2c(sc,c,Vector((x,-.55,2.55+y))); pts.append((v.x,1-v.y))
    return sc,L,pts
if __name__=='__main__':
    size,spp,out=int(sys.argv[1]),int(sys.argv[2]),os.path.abspath(sys.argv[3])+'/'; os.makedirs(out,exist_ok=True); step=int(sys.argv[4]) if len(sys.argv)>4 else 1
    def claim(n):
        try: os.close(os.open(out+n+'.lock',os.O_CREAT|os.O_EXCL)); return True
        except FileExistsError: return False
    if claim('dark'): sc,L,pts=build(size,spp*2,dark=True); render(out+'dark.exr'); print('DONE dark',flush=True)
    sc,L,pts=build(size,spp); json.dump(pts,open(out+'outline.json','w'))
    if claim('lit'): sc.cycles.samples=spp*2; sc.frame_set(0); render(out+'lit.exr'); mask(L,out+'mlit.exr'); sc.cycles.samples=spp; print('DONE lit',flush=True)
    for f in range(HIT,N,step):
        if claim(f'{f:03d}'): sc.frame_set(f); render(out+f'{f:03d}.exr'); mask(L,out+f'm{f:03d}.exr'); print('DONE',f,flush=True)
