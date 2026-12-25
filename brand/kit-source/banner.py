"""Hero: the wordmark in the hall. Rendered as separate lights so the loop can be mixed afterwards."""
from kit import *
def hero(w,h,spp,threads=2,layer='all',width=8.2,cam=((0,-11.2,1.0),(0,0,1.86)),lens=44,z=2.12,half=7.2,shift=(0,0),phase=.12,strip=.16,glow=.06,word=True):
    sc=reset(w,h,spp); fast(threads,ad=.04); on=lambda k: layer=='all' or layer==k
    L=word3d(z=z,glow=glow if on('key') else 0,rough=.17,bevel=.05,width=width) if word else ()
    plane(40,concrete(bump=.05)); S=hall(rows=4,half=half,h=10,power=strip,z0=2.5,gap=3.6)
    for i,sd,e in S:
        if not on(f'strips') and layer!=f's{i}': e.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0
    if on('key'):
        card((0,-13,4.8),(0,0,2),26,10,2.6,(.92,.98,1),bands=2.0,base=.16,soft=.06,phase=phase)
        area((-3.5,-3,8.5),(0,0,2),4,800,(.85,.95,1)); area((0,-.2,8.5),(0,-.2,0),10,500,(.85,.95,1),sy=1.4)
    if on('rim'):
        area((0,2.4,6.8),(0,0,2),7,1300,(.3,.7,1),sy=.8); area((8,1.5,3),(0,0,2),.8,500,(.7,.92,1),sy=5)
    if on('back'): glowplane((0,17,3),24,13,1.0,(.03,.22,.95,1),2.4)
    if layer!='all': bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value=0
    camera(*cam,lens,shift)
    return L
if __name__=='__main__':
    i=sys.argv.index('--'); mode=sys.argv[i+1]
    d=os.getcwd()+'/ban/'; os.makedirs(d,exist_ok=True)
