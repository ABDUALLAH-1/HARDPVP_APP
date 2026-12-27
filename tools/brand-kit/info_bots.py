"""Lay the 30 info titles and 15 bot icons on the leather."""
from compose import *; from multiprocessing import Pool
b=mix(layers(1920,600,**KW['info']),line=1.5,grid=1.4); q=mix(layers(1024,1024,**KW['sq']),line=1.5,ghost=1.15,grid=1.4); os.makedirs('out/info',exist_ok=True); os.makedirs('out/bots',exist_ok=True)
def one(f):
    k=f.split('/')[1]; save(over(b if k=='info' else q,rgba(f)),'out/'+f[3:],optimize=True)
if __name__=='__main__':
    fs=sorted(glob.glob('el/info/*.png')+glob.glob('el/bots/*.png')); 
    with Pool(2) as p: p.map(one,fs)
    print(len(fs))
