"""Set the transparent 3D wordmark or mark on a background with contact shadow and light from the upper right."""
from tex import *
def cut(p,w): im=Image.open(p).convert('RGBA'); im=im.crop(im.getbbox()); return im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
def put(bg,im,cx,cy,shadow=.85,dx=-.012,dy=.020,glow=.0,lift=1.0):
    h,w=bg.shape[:2]; a=np.zeros((h,w,4),'f'); q=np.asarray(im).astype('f')/255; ih,iw=q.shape[:2]; x,y=int(cx*w-iw/2),int(cy*h-ih/2); X0,Y0,X1,Y1=max(x,0),max(y,0),min(x+iw,w),min(y+ih,h); a[Y0:Y1,X0:X1]=q[Y0-y:Y1-y,X0-x:X1-x]
    A_=a[...,3]; s=0
    for t,b in((.4,.004),(1,.010),(1.9,.022)): s=np.maximum(s,np.roll(np.roll(G(A_,b*w),int(dy*h*t*1.4),0),int(dx*w*t),1)*(1.05-.22*t))
    o=bg*(1-np.clip(s*shadow,0,.94))[...,None]
    if glow: o=o+(G(A_,.05*w)*(1-A_)*glow)[...,None]*C(.05,.30,.75)
    return o*(1-A_[...,None])+np.clip(a[...,:3]*lift,0,1)*A_[...,None]
