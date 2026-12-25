"""The star with a trail that both animations use. A class that mixes this in sets w, h, xx and yy."""
from grade import *; from geo import STAR, polys, A
from PIL import ImageDraw
class Comp:
    def star(s,cx,cy,size,ang):
        """anti-aliased star as a mask"""
        g=A.rotate(A.scale(A.translate(STAR,-52,49),size/96,size/96,origin=(0,0)),ang,origin=(0,0)); k=4; R=int(size)+4; im=Image.new('L',(2*R*k,2*R*k)); d=ImageDraw.Draw(im)
        d.polygon([((x+R)*k,(R-y)*k) for x,y in polys(g)[0].exterior.coords],fill=255); a=np.asarray(im.resize((2*R,2*R),Image.LANCZOS)).astype('f')/255
        out=np.zeros((s.h,s.w),'f'); x0,y0=int(round(cx-R)),int(round(cy-R)); X0,Y0,X1,Y1=max(x0,0),max(y0,0),min(x0+2*R,s.w),min(y0+2*R,s.h)
        if X1>X0 and Y1>Y0: out[Y0:Y1,X0:X1]=a[Y0-y0:Y1-y0,X0-x0:X1-x0]
        return out
    def comet(s,x,y,dx,dy,L,size,ang,col,b):
        """star with a tapering trail behind its direction of travel"""
        n=np.hypot(dx,dy); dx,dy=dx/n,dy/n; u=-((s.xx-x)*dx+(s.yy-y)*dy); v=(s.xx-x)*-dy+(s.yy-y)*dx; t=np.clip(u/L,0,1); wd=size*.30*(1-t)+.6
        tail=np.where((u>0)&(u<L),np.exp(-(v/wd)**2)*(1-t)**1.6,0)
        core=np.where((u>0)&(u<L*.6),np.exp(-(v/(wd*.28))**2)*(1-t/.6).clip(0,1)**1.3,0)
        st=s.star(x,y,size,ang); c=np.array(col,'f'); return b*(tail[...,None]*c*1.7+core[...,None]*(c*.4+.6)*1.5+st[...,None]*(c*.35+.65)*4.0)
