from iconcomp import *; import subprocess, shutil; from multiprocessing import Pool
os.makedirs('icf',exist_ok=True); c=IC('ichi',512); pre={n:c.L(n) for f in range(HIT,N) for n in(f'{f:03d}',f'm{f:03d}')}; c.L=pre.__getitem__
def one(f): save(c.out(f),f'icf/{f:03d}.png')
if __name__=='__main__':
    with Pool(3) as p: p.map(one,[f for f in range(N) if f>=HIT])
    os.makedirs('out/icon',exist_ok=True); fs=sorted(glob.glob('icf/*.png'))
    for q in(100,95,90,85,80,72):
        subprocess.run([os.environ.get('GIFSKI','gifski'),'--fps','20','--quality',str(q),'--quiet','--width','512','--height','512','-o','out/icon/server-icon-animated.gif',*fs],check=True); mb=os.path.getsize('out/icon/server-icon-animated.gif')/1e6; print(q,round(mb,2),flush=True)
        if mb<8: break
