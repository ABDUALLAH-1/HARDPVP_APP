from banner import *
w,h,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; NP=int(sys.argv[4]); spp=int(sys.argv[5]); os.makedirs(out,exist_ok=True); out=os.path.abspath(out)+'/'
todo=[('m',0),('rim',0),('back',0)]+[(f's{i}',0) for i in range(4)]+[('key',k) for k in range(NP)]
for l,k in todo:
    n=f'{l}{k:02d}' if l=='key' else l
    try: os.close(os.open(out+n+'.lock',os.O_CREAT|os.O_EXCL))
    except FileExistsError: continue
    L=hero(w,h,spp if l=='key' else spp*2,2,'all' if l=='m' else l,phase=.12+k/NP,strip=.16)
    if l=='m': mask(L,out+'m.exr')
    else: render(out+n+'.exr')
    print('DONE',n,flush=True)
