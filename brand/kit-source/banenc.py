"""Banner frames to GIF. 20 fps, 72 frames; quality steps down until it fits Discord's 10 MB."""
from bancomp import *; import subprocess, glob, shutil
from multiprocessing import Pool
src,NP,N,out,lim=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4],float(sys.argv[5]); G=os.environ.get('GIFSKI','gifski')
fd='banf_'+os.path.basename(src); shutil.rmtree(fd,ignore_errors=True); os.makedirs(fd); C=Comp(src,NP)
def one(i): save(C.out(i/N),f'{fd}/{i:03d}.png')
if __name__=='__main__':
    with Pool(3) as p: p.map(one,range(N))
    fs=sorted(glob.glob(fd+'/*.png')); os.makedirs(os.path.dirname(out),exist_ok=True)
    for q in(100,92,85,78,70,62,55,48,40):
        subprocess.run([G,'--fps','20','--quality',str(q),'--quiet','--width',str(C.w),'--height',str(C.h),'-o',out,*fs],check=True); mb=os.path.getsize(out)/1e6; print(q,round(mb,2),flush=True)
        if mb<lim: break
    subprocess.run(['ffmpeg','-y','-v','error','-framerate','20','-i',fd+'/%03d.png','-c:v','libx264','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',out.replace('.gif','.mp4')],check=True)
