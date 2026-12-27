import bpy, math, sys, os, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from geo import *
from mathutils import Vector
def srgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)
DEEP=srgb('004AAD'); ICE=srgb('5DE0E6'); WHITE=(1,1,1,1)

def reset(w,h,spp=96,transparent=False,threads=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene; sc.render.engine='CYCLES'; c=sc.cycles
    c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.02
    c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'
    c.max_bounces=8; c.glossy_bounces=5; c.diffuse_bounces=2; c.volume_bounces=0; c.caustics_reflective=False; c.caustics_refractive=False
    c.sample_clamp_indirect=6; c.seed=7
    sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.resolution_percentage=100
    sc.render.film_transparent=transparent; sc.render.use_persistent_data=True
    sc.view_settings.view_transform='Raw'
    im=sc.render.image_settings; im.file_format='OPEN_EXR'; im.color_mode='RGBA'; im.color_depth='16'
    wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True
    wd.node_tree.nodes['Background'].inputs[0].default_value=(0.0004,0.001,0.002,1)
    if threads: sc.render.threads_mode='FIXED'; sc.render.threads=threads
    return sc
def link(o): bpy.context.scene.collection.objects.link(o); return o
import mapbox_earcut as _ec
def _tri(p):
    rings=[list(r.coords)[:-1] for r in [p.exterior,*p.interiors]]; v=np.array([q for r in rings for q in r],'f8'); e=np.cumsum([len(r) for r in rings]).astype('u4')
    return v,_ec.triangulate_float64(v,e).reshape(-1,3)
def _inset(c,b):
    """move every corner of a ring inwards by b along its mitre, keeping the vertex order"""
    a=np.array(c); p=np.roll(a,1,0); n=np.roll(a,-1,0); u=a-p; v=n-a; u/=np.linalg.norm(u,axis=1)[:,None]+1e-12; v/=np.linalg.norm(v,axis=1)[:,None]+1e-12
    nu=np.stack([-u[:,1],u[:,0]],1); nv=np.stack([-v[:,1],v[:,0]],1); m=nu+nv; d=(m*nu).sum(1); return a+m/np.maximum(d,.35)[:,None]*b
def _clean(c):
    o=[c[0]]
    for q in c[1:]:
        if math.dist(q,o[-1])>1e-4: o.append(q)
    return o if math.dist(o[0],o[-1])>1e-4 else o[:-1]
def solid(g,depth=.2,bevel=.02,mat=None,name='s',seg=1,upright=True,side=None):
    """Extrude a flat shape with a chiselled edge. Faces -Y when upright, centred on its own depth."""
    vs=[];fs=[];mi=[]
    def add(v,t,flip=False,m=0):
        o=len(vs); vs.extend(v); fs.extend([[o+i for i in (f[::-1] if flip else f)] for f in t]); mi.extend([m]*len(t))
    def ccw(v,t): return [f if (v[f[1]][0]-v[f[0]][0])*(v[f[2]][1]-v[f[0]][1])-(v[f[1]][1]-v[f[0]][1])*(v[f[2]][0]-v[f[0]][0])>0 else f[::-1] for f in t.tolist()]
    F=depth/2; from shapely.geometry.polygon import orient
    if bevel: g=g.simplify(bevel*.07)
    for p in polys(g):
        p=orient(p); steps=[(0,F-bevel)] if bevel else [(0,F)]
        if bevel:
            for k in range(1,seg+1): u=k/seg*math.pi/2; steps.append((bevel*(1-math.cos(u)) if seg>1 else bevel, F-bevel+bevel*(math.sin(u) if seg>1 else 1)))
        prev=p
        if bevel:
            rings=[_clean(list(r.coords)[:-1]) for r in [p.exterior,*p.interiors]]; ins=[_inset(r,bevel) for r in rings]; q=Polygon(ins[0],ins[1:])
            if q.is_valid and q.area<p.area:
                for r in rings:
                    n=len(r); o=len(vs); L=len(steps)
                    for off,z in steps: vs.extend([(x,y,z) for x,y in _inset(r,off)])
                    for k in range(L-1): fs.extend([[o+k*n+i,o+k*n+(i+1)%n,o+(k+1)*n+(i+1)%n,o+(k+1)*n+i] for i in range(n)]); mi.extend([0]*n)
                steps=steps[:1]; prev=q
        for (o0,z0),(o1,z1) in zip(steps,steps[1:]):
            q=p.buffer(-o1,join_style=2,mitre_limit=4); q=q if not q.is_empty else None
            outer=set((round(x,7),round(y,7)) for a in polys(prev) for r in [a.exterior,*a.interiors] for x,y in r.coords)
            for ring in polys(prev.difference(q) if q else prev):
                v,t=_tri(ring); add([(x,y,z0 if (round(x,7),round(y,7)) in outer else z1) for x,y in v],ccw(v,t))
            prev=q
            if q is None: break
        for a in (polys(prev) if prev is not None else []):
            v,t=_tri(a); add([(x,y,F) for x,y in v],ccw(v,t))
        v,t=_tri(p); add([(x,y,-F) for x,y in v],ccw(v,t),flip=True,m=1)
        zt=F-bevel if bevel else F
        for r in [p.exterior,*p.interiors]:
            c=list(r.coords)[:-1]; n=len(c); o=len(vs); vs.extend([(x,y,-F) for x,y in c]+[(x,y,zt) for x,y in c]); fs.extend([[o+i,o+(i+1)%n,o+n+(i+1)%n,o+n+i] for i in range(n)]); mi.extend([1]*n)
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs)
    if mat: me.materials.append(mat); me.materials.append(side or mat)
    me.polygons.foreach_set('material_index',mi); me.update()
    o=link(bpy.data.objects.new(name,me))
    if upright: o.rotation_euler=(math.pi/2,0,0)
    return o
class N:
    def __init__(s,mat): s.t=mat.node_tree; s.n=s.t.nodes; s.l=s.t.links
    def __call__(s,typ,**kw):
        n=s.n.new(typ)
        for k,v in kw.items():
            if k.startswith('i_'):
                k=k[2:]; k=int(k) if k.isdigit() else k; n.inputs[k].default_value=v
            else: setattr(n,k,v)
        return n
    def link(s,a,b): s.l.new(a,b)
def ramp(n,stops):
    r=n('ShaderNodeValToRGB'); e=r.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for i,(p,c) in enumerate(stops): e[i].position=p; e[i].color=c if len(c)==4 else (*c,1)
    return r
def newmat(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; return m,N(m),m.node_tree.nodes['Principled BSDF']
def brand_metal(x0,x1,axis=0,c0=DEEP,c1=ICE,glow=.0,rough=.24,name='brand',mid=None,scale=6):
    """Anodised metal carrying the logo gradient between x0 and x1 in the shape's own space."""
    m,n,b=newmat(name); tc=n('ShaderNodeTexCoord'); sx=n('ShaderNodeSeparateXYZ'); n.link(tc.outputs['Object'],sx.inputs[0])
    mr=n('ShaderNodeMapRange'); mr.inputs[1].default_value=x0; mr.inputs[2].default_value=x1; n.link(sx.outputs[axis],mr.inputs[0])
    st=[(0,c0),(1,c1)] if not mid else [(0,c0),(.5,mid),(1,c1)]
    r=ramp(n,st); n.link(mr.outputs[0],r.inputs[0]); n.link(r.outputs[0],b.inputs['Base Color'])
    b.inputs['Metallic'].default_value=1
    ns=n('ShaderNodeTexNoise',i_Scale=scale,i_Detail=3.0,i_Roughness=.65); n.link(tc.outputs['Object'],ns.inputs['Vector'])
    rr=n('ShaderNodeMapRange'); rr.inputs[1].default_value=.35; rr.inputs[2].default_value=.7; rr.inputs[3].default_value=rough*.88; rr.inputs[4].default_value=rough*1.3
    n.link(ns.outputs[0],rr.inputs[0]); n.link(rr.outputs[0],b.inputs['Roughness'])
    # sandblast grain
    g=n('ShaderNodeTexNoise',i_Scale=scale*45,i_Detail=1.0); n.link(tc.outputs['Object'],g.inputs['Vector'])
    bp=n('ShaderNodeBump',i_Strength=.07,i_Distance=.02); n.link(g.outputs[0],bp.inputs['Height']); n.link(bp.outputs[0],b.inputs['Normal'])
    if glow: n.link(r.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=glow
    return m
def metal(color,rough=.3,name='metal',scale=6,glow=0):
    c=color if len(color)==4 else (*color,1); return brand_metal(0,1,0,c,c,rough=rough,name=name,scale=scale,glow=glow)
def emit(color,strength,name='emit'):
    m,n,b=newmat(name); b.inputs['Base Color'].default_value=(0,0,0,1); b.inputs['Emission Color'].default_value=color; b.inputs['Emission Strength'].default_value=strength; return m
def concrete(name='floor',wet=.5,base=.02,scale=.6,bump=.12):
    m,n,b=newmat(name); tc=n('ShaderNodeTexCoord')
    big=n('ShaderNodeTexNoise',i_Scale=scale,i_Detail=4.0,i_Roughness=.6); n.link(tc.outputs['Object'],big.inputs['Vector'])
    fine=n('ShaderNodeTexNoise',i_Scale=scale*22,i_Detail=5.0,i_Roughness=.7); n.link(tc.outputs['Object'],fine.inputs['Vector'])
    w=ramp(n,[(0.5-.13*wet-.02,(1,1,1)),(0.5+.16,(0,0,0))]); n.link(big.outputs[0],w.inputs[0])
    rr=n('ShaderNodeMapRange'); rr.inputs[1].default_value=0; rr.inputs[2].default_value=1; rr.inputs[3].default_value=.42; rr.inputs[4].default_value=.07; n.link(w.outputs[0],rr.inputs[0])
    n.link(rr.outputs[0],b.inputs['Roughness'])
    c=ramp(n,[(.3,(base*.35,base*.4,base*.5)),(.75,(base*1.6,base*1.7,base*1.9))]); n.link(fine.outputs[0],c.inputs[0]); n.link(c.outputs[0],b.inputs['Base Color'])
    inv=n('ShaderNodeMath',operation='SUBTRACT',i_0=1.08); n.link(w.outputs[0],inv.inputs[1])
    bp=n('ShaderNodeBump',i_Distance=.05); mu=n('ShaderNodeMath',operation='MULTIPLY',i_1=bump*3); n.link(inv.outputs[0],mu.inputs[0]); n.link(mu.outputs[0],bp.inputs['Strength'])
    n.link(fine.outputs[0],bp.inputs['Height']); n.link(bp.outputs[0],b.inputs['Normal']); b.inputs['IOR'].default_value=1.5
    return m
def area(loc,target,size,power,color=(1,1,1),sy=None,cam=False,spread=180):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.color=color[:3]; l.size=size; l.spread=math.radians(spread)
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=link(bpy.data.objects.new('a',l)); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=cam; return o
def camera(loc,target,lens=50,shift=(0,0),dof=None):
    c=bpy.data.cameras.new('c'); c.lens=lens; c.shift_x,c.shift_y=shift; o=link(bpy.data.objects.new('c',c)); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o
    if dof: c.dof.use_dof=True; c.dof.focus_distance=(Vector(target)-Vector(loc)).length; c.dof.aperture_fstop=dof
    return o
def plane(size,mat,loc=(0,0,0),rot=(0,0,0)):
    me=bpy.data.meshes.new('p'); s=size; me.from_pydata([(-s,-s,0),(s,-s,0),(s,s,0),(-s,s,0)],[],[(0,1,2,3)]); me.materials.append(mat); o=link(bpy.data.objects.new('p',me)); o.location=loc; o.rotation_euler=rot; return o
def render(path):
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
def load(path):
    im=bpy.data.images.load(path,check_existing=False); im.colorspace_settings.name='Non-Color'; w,h=im.size; a=np.empty(w*h*4,'f'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h,w,4)[::-1].copy()
# ---- set pieces
def slab(w,h): return poly([(0,0),(w,0),(w+h*SL,h),(h*SL,h)])
def hall(rows=6,gap=3.2,half=5.2,h=7.5,w=.9,depth=.5,power=1.0,z0=2.0,strips=True):
    """Leaning fins on both sides, a strip of light between each: the app's six rank bars as a building."""
    dark,n,b=newmat('fin'); b.inputs['Base Color'].default_value=(.003,.005,.009,1); b.inputs['Metallic'].default_value=.3; b.inputs['Roughness'].default_value=.42
    out=[]
    for i in range(rows):
        t=i/(max(rows-1,1)); col=tuple((.02,.16,.95)[k]*(1-t)+(.10,.55,1)[k]*t for k in range(3))+(1,)
        for sd in(-1,1):
            y=z0+i*gap; x=sd*(half) 
            g=slab(w,h); o=solid(g,depth,.03,dark,'fin'); o.location=(x-w/2-h*SL/2,y,0)
            if strips:
                e=emit(col,9*power,f'strip{i}'); s=solid(slab(.09,h),.05,.0,e,'strip'); s.location=(x-sd*(w/2+.09)-h*SL/2-.045,y+.1,0); out.append((i,sd,e))
    return out
LB=(.10,.55,1,1); LD=(.02,.16,.95,1)   # light colours: the brand pair pushed for light, so highlights do not turn green
def card(loc,target,w,h,strength,color=(1,1,1),bands=3.0,lean=SL,sharp=.5,cam=False,name='card',base=.12,phase=0.0,soft=.12):
    """Softbox seen only in reflections: slanted bands so flat metal picks up streaks at the logo's angle."""
    m=bpy.data.materials.new(name); m.use_nodes=True; n=N(m); n.n.clear(); out=n('ShaderNodeOutputMaterial'); e=n('ShaderNodeEmission'); n.link(e.outputs[0],out.inputs[0])
    tc=n('ShaderNodeTexCoord'); sx=n('ShaderNodeSeparateXYZ'); n.link(tc.outputs['UV'],sx.inputs[0])
    a=n('ShaderNodeMath',operation='MULTIPLY_ADD',i_1=-lean*h/w,i_2=0.0); n.link(sx.outputs[1],a.inputs[0])
    b=n('ShaderNodeMath',operation='ADD'); n.link(sx.outputs[0],b.inputs[0]); n.link(a.outputs[0],b.inputs[1])
    c=n('ShaderNodeMath',operation='MULTIPLY_ADD',i_1=bands,i_2=phase); n.link(b.outputs[0],c.inputs[0]); fr=n('ShaderNodeMath',operation='FRACT'); n.link(c.outputs[0],fr.inputs[0])
    r=ramp(n,[(0,(base,)*3),(sharp-soft,(base,)*3),(sharp,(1,1,1)),(min(sharp+.18,.98),(1,1,1)),(min(sharp+.18+soft,1),(base,)*3)]); n.link(fr.outputs[0],r.inputs[0])
    ed=n('ShaderNodeMath',operation='MULTIPLY',i_1=strength); n.link(r.outputs[0],ed.inputs[0]); n.link(ed.outputs[0],e.inputs[1]); e.inputs[0].default_value=(*color[:3],1)
    me=bpy.data.meshes.new('card'); me.from_pydata([(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[],[(0,1,2,3)]); uv=me.uv_layers.new(); 
    for i,u in enumerate([(0,0),(1,0),(1,1),(0,1)]): uv.data[i].uv=u
    me.materials.append(m); o=link(bpy.data.objects.new('card',me)); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=cam
    return o,ed
def glowplane(loc,w,h,strength,color,power=2.0,name='gp'):
    """soft round light at the end of the hall"""
    m=bpy.data.materials.new(name); m.use_nodes=True; n=N(m); n.n.clear(); out=n('ShaderNodeOutputMaterial'); e=n('ShaderNodeEmission'); n.link(e.outputs[0],out.inputs[0]); e.inputs[0].default_value=color
    tc=n('ShaderNodeTexCoord'); mp=n('ShaderNodeMapping'); mp.inputs[1].default_value=(-1,-1,0); mp.inputs[3].default_value=(2,2,1); n.link(tc.outputs['UV'],mp.inputs[0]); g=n('ShaderNodeTexGradient',gradient_type='SPHERICAL'); n.link(mp.outputs[0],g.inputs[0])
    p=n('ShaderNodeMath',operation='POWER',i_1=power); n.link(g.outputs[1],p.inputs[0]); q=n('ShaderNodeMath',operation='MULTIPLY',i_1=strength); n.link(p.outputs[0],q.inputs[0]); n.link(q.outputs[0],e.inputs[1])
    me=bpy.data.meshes.new('gp'); me.from_pydata([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[],[(0,1,2,3)]); uv=me.uv_layers.new()
    for i,u in enumerate([(0,0),(1,0),(1,1),(0,1)]): uv.data[i].uv=u
    me.materials.append(m); o=link(bpy.data.objects.new('gp',me)); o.location=loc; return o,q
def fast(threads=0,spp=None,ad=.06):
    c=bpy.context.scene.cycles; c.adaptive_threshold=ad; c.max_bounces=5; c.glossy_bounces=4; c.diffuse_bounces=1
    if spp: c.samples=spp
    if threads: bpy.context.scene.render.threads_mode='FIXED'; bpy.context.scene.render.threads=threads
def word3d(width=7.6,depth=.6,bevel=.045,z=2.0,rough=.2,glow=.1,y=0,x=0,**k):
    h,r=wordmark(); s=width/57686; f=lambda g:A.scale(A.translate(g,-29011,-11600),s,s,origin=(0,0)); h,r=f(h),f(r); b=h.bounds; rb=r.bounds
    oh=solid(h,depth,bevel,brand_metal(b[0],b[2],0,name='mh',rough=rough,glow=glow,**k)); o=solid(r,depth,bevel,brand_metal(rb[1]*.75,rb[3]*.45,1,name='mr',rough=rough,glow=glow,**k))
    for q in(oh,o): q.location=(x,y,z)
    return oh,o

def mask(objs,path):
    """alpha of just these objects, from the same camera"""
    sc=bpy.context.scene; keep=[(o,o.hide_render) for o in sc.objects]; c=sc.cycles; old=(c.samples,c.use_denoising,sc.render.film_transparent)
    for o in sc.objects: o.hide_render=not(o in objs or o.type=='CAMERA')
    c.samples=8; c.use_denoising=False; sc.render.film_transparent=True; render(path)
    for o,v in keep: o.hide_render=v
    c.samples,c.use_denoising,sc.render.film_transparent=old

OPEN={'trophy','link','gift','crosshair','refresh','queue','swords','allies','door','headset','mic','podium'}
def inlay(name,g):
    """what shows through closed holes: a recessed plate, so F1 or a tick reads against dark metal, not the room"""
    if name in OPEN: return None
    p=unary_union([Polygon(q.exterior) for q in polys(g)]).difference(g).buffer(.02,join_style=2); return p if not p.is_empty else None
def icon3d(name,w,loc,yaw=0,depth=.62,bevel=.05,rough=.17,glow=.2,pitch=0,c0=DEEP,c1=ICE,plate=(.002,.006,.02,1)):
    import icons
    g=icons.get(name,w); b=g.bounds; parent=link(bpy.data.objects.new('e',None)); parent.location=loc; parent.rotation_euler=(math.radians(pitch),0,math.radians(yaw)); out=[]
    o=solid(g,depth,bevel,brand_metal(b[0],b[2],0,c0,c1,name='ic',rough=rough,glow=glow),seg=3); o.parent=parent; out.append(o)
    k=inlay(name,g)
    if k is not None: q=solid(k,depth*.3,0,metal(plate,.3,name='plate')); q.parent=parent; q.location=(0,.02,0); out.append(q)
    return out,g,parent
