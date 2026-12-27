"""Every still on the leather background."""
from compose import *; import os, sys
from tiles import c8
WM='out/logo/wordmark-3d.png'; MK='out/logo/mark-3d.png'
def paste(cv,im,cx,cy): cv.alpha_composite(im,(int(cx*cv.width-im.width/2),int(cy*cv.height-im.height/2)))  if True else None
def crop_paste(cv,im,cx,cy):
    x,y=int(cx*cv.width-im.width/2),int(cy*cv.height-im.height/2); l,t=max(-x,0),max(-y,0); r,b=min(im.width,cv.width-x),min(im.height,cv.height-y); cv.alpha_composite(im.crop((l,t,r,b)),(x+l,y+t))
def scene(w,h,items,out,bg={},mx=dict(line=1.25,grid=1.2),glow=.10):
    cv=Image.new('RGBA',(w,h)); 
    for p,ww,cx,cy in items: crop_paste(cv,cut(p,int(ww*w)) if isinstance(p,str) else p,cx,cy)
    o=over(mix(layers(w,h,**bg),**mx),cv,glow); os.makedirs(os.path.dirname(out),exist_ok=True); save(o,out,optimize=True); print('DONE',out,flush=True); return o
t=lambda n: f'el/text/{n}.png'
def ring(D,R,th,c0,c1):
    """avatar ring in the logo gradient, with a lit top edge"""
    z=int(2*R+th*2+8); yy,xx=np.mgrid[0:z,0:z].astype('f'); c=z/2; r=np.hypot(xx-c+.5,yy-c+.5); m=np.clip(th/2-np.abs(r-R)+.5,0,1); tt=np.clip((xx/z)*.6+(1-yy/z)*.4,0,1)[...,None]; col=c0*(1-tt)+c1*tt
    nx,ny=(xx-c)/np.maximum(r,1),(yy-c)/np.maximum(r,1); s=np.clip((r-R)/(th/2),-1,1); l=(nx*.55-ny*.83)*s; col=np.clip(col*(1+.45*l)[...,None]+np.clip(l-.45,0,1)[...,None]*.7,0,1); return Image.fromarray((np.concatenate([col,m[...,None]],-1)*255).astype('u1'),'RGBA')
def welcome():
    w,h=2048,1000; cx,cy,R=.2080,.475,262; b=mix(layers(w,h,k=.95,rh=.13,ghost=.85))
    yy,xx=np.mgrid[0:h,0:w].astype('f'); d=np.hypot(xx-cx*w,yy-cy*h); m=np.clip(R-d,0,1); b=shadow(b,np.clip(R+16-d,0,1),s=.9); b=b*(1-m*.80)[...,None]+(m*.012)[...,None]
    cv=Image.new('RGBA',(w,h)); crop_paste(cv,ring(None,R+9,20,c8('0f5fe0'),c8('5de0e6')),cx,cy); crop_paste(cv,cut(t('welcome'),1060),.655,.375); o=over(b,cv,.12,.7); os.makedirs('out/welcome',exist_ok=True); save(o,'out/welcome/welcome-background.png',optimize=True)
    im=Image.fromarray((o*255+.5).astype('u1')); im.resize((1024,500),Image.LANCZOS).save('out/welcome/welcome-background-1024x500.png',optimize=True)
    from PIL import ImageFont; ex=im.copy(); D=504; av=Image.open('out/bots/01-hardpvp.png').convert('RGB').resize((D,D),Image.LANCZOS); q=Image.new('L',(D*4,D*4)); ImageDraw.Draw(q).ellipse((0,0,D*4-1,D*4-1),fill=255); ex.paste(av,(round(cx*w-D/2),round(cy*h-D/2)),q.resize((D,D),Image.LANCZOS)); dr=ImageDraw.Draw(ex)
    dr.text((820,500),'NewPlayer',font=ImageFont.truetype(HERE+'fonts/saira-bold-italic.ttf',96),fill=(255,255,255)); dr.text((814,622),'Member 128',font=ImageFont.truetype(HERE+'fonts/saira-semibold-normal.ttf',52),fill=(150,228,240)); ex.save('out/welcome/welcome-example.png',optimize=True); print('DONE welcome',cx*w/2,cy*h/2,flush=True)
J={
'banner':lambda: scene(1920,1080,[(WM,.60,.5,.485)],'out/banner/server-banner-still.png'),
'invite':lambda: (scene(1920,1080,[(WM,.56,.5,.425),(t('join'),.36,.5,.775)],'out/invite/invite-banner.png'),scene(1920,1080,[(WM,.27,.5,.155),(t('star-l'),.20,.035,.60),(t('star-r'),.22,.955,.56)],'out/invite/invite-splash.png')),
'welcome':welcome,
'x':lambda: scene(3000,1000,[(WM,.40,.625,.47)],'out/extra/1-x-header.png',bg=dict(k=1.0,rh=.15,gtop=.05)),
'yt':lambda: scene(2560,1440,[(WM,.325,.5,.5)],'out/extra/2-youtube-banner.png'),
'story':lambda: scene(1080,1920,[(WM,.74,.5,.185),(t('1v1'),.56,.56,.395),(t('2v2'),.60,.50,.565),(t('3v3'),.60,.44,.735)],'out/extra/3-story.png',bg=KW['tall']),
'post':lambda: scene(1080,1350,[(MK,.60,.5,.345),(t('find'),.74,.5,.715)],'out/extra/4-feed-post.png',bg=KW['post']),
'event':lambda: scene(1600,640,[(t('fight-night'),.48,.35,.47),(t('star-l'),.155,.665,.60),(t('star-r'),.195,.785,.40)],'out/extra/5-event-cover.png',bg=dict(k=.72,rh=.155,gtop=.05,ghost=.90)),
'wall':lambda: scene(3840,2160,[(MK,.30,.5,.47)],'out/extra/6-wallpaper.png'),
'stream':lambda: scene(1920,1080,[(WM,.27,.5,.205),(t('soon'),.62,.5,.585)],'out/extra/7-stream-screen.png'),
'profile':lambda: scene(1360,480,[(WM,.40,.625,.47)],'out/bots/bot-profile-banner.png',bg=dict(k=.48,rh=.15,gtop=.05)),
}
if __name__=='__main__':
    for k in sys.argv[1:]: J[k]()
