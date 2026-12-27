"""Transparent frames of the 3D mark: resting, powered down, and the one spin after the hit."""
from pieces import *; import json; from bpy_extras.object_utils import world_to_camera_view as w2c
N,HIT,END=80,44,79
def theta(f): u=min(max((f-HIT)/(END-HIT),0),1); return 360*(1-(1-u)**3.0)
def build(size,spp,th=2,k=1.0,glow=.22):
    sc=reset(size,size,spp,True); fast(th); c=rig(10.2,.12,k); L=icon3d('mark',7.2,(0,0,0),0,1.15,.10,.17,glow)[0]; p=L[0].parent; fl=area((-1,-9,4),(0,0,0),5,0,(.45,.8,1)); fb=area((0,6,5),(0,0,0),6,0,(.25,.65,1),sy=1.5)
    for f in range(-1,N+2):
        p.rotation_euler[2]=math.radians(-theta(f)); p.keyframe_insert('rotation_euler',index=2,frame=f); e=math.exp(-(f-HIT)/3.0) if f>=HIT else 0
        for l,q in((fl,1600),(fb,2600)): l.data.energy=q*e; l.data.keyframe_insert('energy',frame=f)
    sc.render.use_motion_blur=True; sc.render.motion_blur_shutter=.4; sc.frame_set(0); bpy.context.view_layer.update()
    g=icons.get('mark',7.2); pts=[]
    for x,y in list(polys(g)[0].exterior.coords)[:-1]: v=w2c(sc,c,Vector((x,-.575,y))); pts.append((v.x,1-v.y))
    return sc,pts
if __name__=='__main__':
    size,spp,out=int(sys.argv[1]),int(sys.argv[2]),os.path.abspath(sys.argv[3])+'/'; step=int(sys.argv[4]) if len(sys.argv)>4 else 1; os.makedirs(out,exist_ok=True)
    def cl(n):
        try: os.close(os.open(out+n+'.lock',os.O_CREAT|os.O_EXCL)); return True
        except FileExistsError: return False
    if cl('dark'): sc,p=build(size,spp,2,.10,.015); shoot(out+'dark')
    sc,p=build(size,spp); json.dump(p,open(out+'outline.json','w'))
    if cl('lit'): shoot(out+'lit')
    for f in range(HIT,N,step):
        if cl(f'{f:03d}'): sc.frame_set(f); shoot(out+f'{f:03d}')
