from kit import *; import icons, time
STEEL=((.52,.62,.72),(.93,.97,1.0))
def title_geo(lines,cap=1.0,track=.0):
    """one or two lines, the second stepped back along the lean, like HARD over PVP"""
    gs=[text(l,'black-wide-italic',cap/.7,track) for l in lines]; ch=[g.bounds for g in gs]
    if len(gs)==1: return gs[0]
    lead=cap*1.17; x0=min(b[0] for b in ch); out=[]
    out.append(A.translate(gs[0],lead*.30-ch[0][0],lead)); out.append(A.translate(gs[1],-ch[1][0],0)); return unary_union(out)
def scene(lines,icon,w=1920,h=600,spp=24,threads=2,yaw=-22,maxw=9.1,cap1=2.45,cap2=1.5,iconw=3.35,ix=4.95,tx=-7.05,phase=.12):
    sc=reset(w,h,spp); fast(threads,ad=.05)
    g=title_geo(lines,cap1 if len(lines)==1 else cap2); b=g.bounds; s=min(1,maxw/(b[2]-b[0])); g=A.scale(A.translate(g,-b[0],-b[1]),s,s,origin=(0,0)); b=g.bounds
    st=brand_metal(b[1]-.3,b[3],1,(.30,.50,.80,1),(.95,.98,1,1),name='steel',rough=.2,glow=.05); o=solid(g,.42,.035,st,seg=3); H=b[3]; o.location=(tx,0,2.13-H/2)
    ig=icons.get(icon,iconw); ib=ig.bounds
    ic,_,_=icon3d(icon,iconw,(ix,.2,max(2.13,-ib[1]+.28)),yaw)
    plane(40,concrete(bump=.05)); hall(rows=4,half=9.6,h=10,power=.16,z0=2.0,gap=3.4)
    card((0,-13,4.8),(0,0,2),30,10,2.3,(.92,.98,1),bands=2.3,base=.24,soft=.06,phase=phase)
    area((0,-.2,8.5),(0,-.2,0),16,900,(.85,.95,1),sy=1.6); area((-4,-4,8),(-3,0,2),4,500,(.85,.95,1)); area((3,2.6,6.8),(4,0,2),7,1500,(.3,.7,1),sy=.8); area((11,1.5,3),(5,0,2),.8,500,(.7,.92,1),sy=5)
    glowplane((6.5,16,3.2),22,13,.75,(.03,.22,.95,1),2.4)
    camera((0,-15.4,1.3),(0,0,2.0),36*15.4/16.2)
    return [o,*ic]
if __name__=='__main__':
    i=sys.argv.index('--'); out,icon,w,h,spp=sys.argv[i+1:i+6]; lines=sys.argv[i+6:]
    os.makedirs(os.path.dirname(out),exist_ok=True); t=time.time(); L=scene(lines,icon,int(w),int(h),int(spp),phase=(sum(map(ord,icon))%10)/10); render(out+'.exr'); mask(L,out+'_m.exr'); print('DONE',out,round(time.time()-t))
