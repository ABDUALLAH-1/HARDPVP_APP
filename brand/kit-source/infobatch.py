from info import *; from infolist import INFO; import infograde
only=[x for x in sys.argv[1:] if not x.startswith('-')]
d=os.getcwd()+'/out/info/'; os.makedirs(d,exist_ok=True)
for i,(k,ic,l) in enumerate(INFO):
    if only and k not in only: continue
    n=f'{i+1:02d}-{k}'; lock=d+n+'.lock'
    try: os.close(os.open(lock,os.O_CREAT|os.O_EXCL))
    except FileExistsError: continue
    L=scene(l,ic,1920,600,20,phase=(i*37%100)/100); render(d+n+'.exr'); mask(L,d+n+'_m.exr'); infograde.go(d+n,d+n+'.png',seed=1+i%5); os.remove(d+n+'.exr'); os.remove(d+n+'_m.exr'); print('DONE',n,flush=True)
