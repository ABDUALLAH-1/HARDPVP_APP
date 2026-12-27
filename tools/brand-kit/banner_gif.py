"""Animated banner. The print goes quiet, two stars meet behind the name, and light runs out along the giant H and up through the lettering."""
from statics import *; from comet import Comp
W_,H_,N=960,540,72; HIT=.66
class B(Comp):
    def __init__(s):
        s.h,s.w=H_,W_; s.yy,s.xx=np.mgrid[0:H_,0:W_].astype('f'); s.D=layers(W_,H_,k=.56); cv=Image.new('RGBA',(W_,H_)); crop_paste(cv,cut(WM,int(.62*W_)),.5,.485); q=np.asarray(cv).astype('f')/255; s.L,s.m=q[...,:3],q[...,3:]
        s.sh=shadow(np.ones((H_,W_,3),'f'),q[...,3]); s.halo=G(q[...,3],.045*W_)[...,None]*(1-s.m)
    def out(s,t):
        h,w=s.h,s.w; since=(t-HIT)%1.0; fade=1-smooth(since,.56,.76); fl=np.exp(-since/.050)*float(smooth(np.array(since),0,.010)) if since<.45 else 0.; D=s.D
        run=D['run']; on=(since<.56); front=since*3.0; after=smooth(front-run,0,.04) if on else 1.; G_=[fade*(float(smooth(np.array(since),.03+.035*i,.05+.035*i)) if on else 1.) for i in range(4)]; gh=[.34+.66*G_[i]+2.1*(np.exp(-max(since-.04-.035*i,0)/.07) if on and since>.04+.035*i else 0) for i in range(4)]
        pulse=(np.exp(-np.clip(front-run,0,9)/.10)*(front>run)*np.exp(-since/.16)) if on else 0
        o=mix(D,line=(.35+.65*fade*after),ghost=gh,grid=.5+.5*fade+2*fl,lift=.82+.18*fade+.35*fl,noise=.005); o=o*s.sh; tr=(np.exp(-(D['dist']/1.15)**2)+.16*np.exp(-D['dist']/7))*pulse if on else 0
        lit=.42+.58*fade; b=(t-.03)/.24; g=0
        if 0<b<1: q=(s.xx+s.yy*SL)/w; g=np.exp(-((q-(.12+b*1.25))/.055)**2)*np.sin(np.pi*b)
        L=s.L*lit*(1+.85*(g if isinstance(g,int) else g[...,None]))+(0 if isinstance(g,int) else (g*.10)[...,None]); beh=np.zeros((h,w,3),'f')+(tr[...,None]*C(.10,.50,1.0)*3.2 if on else 0); cx,cy=.5*w,.485*h; q=(t-(HIT-.25))/.25
        if 0<q<=1:
            e=q**1.7
            for sd,col in((-1,(.05,.30,1)),(1,(.18,.75,1))):
                X0,Y0=cx+sd*w*.64,cy-sd*h*.36; x,y=X0+(cx-X0)*e,Y0+(cy-Y0)*e; c=s.comet(x,y,cx-X0,cy-Y0,w*(.12+.30*q),h*.125,sd*q*200,col,float(smooth(np.array(q),0,.10))); beh+=c; wash=blur(np.minimum(c,2.5),h*.085); L=L+s.L*np.minimum(wash*13,2.2)
        if since<.35:
            r=np.hypot(s.xx-cx,(s.yy-cy)*1.3)/w; beh+=(fl*np.exp(-(r/.062)**1.0)*6)[...,None]*C(.42,.78,1); R=np.random.default_rng(9)
            for j in range(52):
                th=R.uniform(0,2*np.pi); sp=R.uniform(.3,1); d=sp*(1-np.exp(-since/.10))*w*.60; x,y=cx+np.cos(th)*d,cy+np.sin(th)*d*.62+h*2.4*since**2; b_=np.exp(-since/.085)*R.uniform(.5,1); le=2.5+w*.03*np.exp(-since/.05)
                if b_>.03 and 0<x<w and 0<y<h:
                    K=int(le*3+4); x0,x1,y0,y1=max(0,int(x)-K),min(w,int(x)+K),max(0,int(y)-K),min(h,int(y)+K); X,Y=s.xx[y0:y1,x0:x1]-x,s.yy[y0:y1,x0:x1]-y; ux,uy=np.cos(th),np.sin(th)*.62; n=np.hypot(ux,uy); ux,uy=ux/n,uy/n; beh[y0:y1,x0:x1]+=(b_*3*np.exp(-((X*ux+Y*uy)/le)**2-((X*-uy+Y*ux)/1.05)**2))[...,None]*C(.35,.8,1)
        L=L*(1+.75*fl)+fl*.10; o=o+s.halo*C(.05,.26,.62)*(.05+.10*fade+.45*fl); g=beh+.5*blur(beh,h*.012)+.20*blur(beh,h*.045); o=1-(1-np.clip(o,0,1))*(1-np.clip(enc(tone(g)),0,.985)); o=o*(1-s.m)+np.clip(L,0,1)*s.m
        fr=blur(beh,h*.10)*.035; return np.clip(1-(1-o)*(1-np.clip(fr,0,.6)),0,1)
if __name__=='__main__':
    import subprocess,glob; from multiprocessing import Pool; c=B(); os.makedirs('frames_banner',exist_ok=True); os.makedirs('out/banner',exist_ok=True)
    def one(i): save(c.out(i/N),f'frames_banner/{i:03d}.png')
    if len(sys.argv)>1:
        ts=[0,6,14,22,30,34,38,42,45,47,48,49,51,54,58,64]; [one(i) for i in ts]; f=[np.asarray(Image.open(f'frames_banner/{i:03d}.png'))/255. for i in ts]; save(np.concatenate([np.concatenate(f[i:i+4],1) for i in range(0,16,4)],0)[::2,::2],'mot.png'); sys.exit()
    with Pool(3) as p: p.map(one,range(N))
    fs=sorted(glob.glob('frames_banner/*.png'))
    for q in(96,92,88,84,80,75,70,64):
        subprocess.run([os.environ.get('GIFSKI','gifski'),'--fps','20','--quality',str(q),'--quiet','--width','960','--height','540','-o','out/banner/server-banner-animated.gif',*fs],check=True); mb=os.path.getsize('out/banner/server-banner-animated.gif')/1e6; print(q,round(mb,2),flush=True)
        if mb<8.4: break
    subprocess.run(['ffmpeg','-y','-v','error','-framerate','20','-i','frames_banner/%03d.png','-c:v','libx264','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart','out/banner/server-banner-animated.mp4'],check=True)
