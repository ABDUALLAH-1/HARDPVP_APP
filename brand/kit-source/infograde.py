from kit import load; from grade import *; import sys
def go(p,out,seed=1):
    a=load(p+'.exr'); m=1-load(p+'_m.exr')[...,3:]*.92
    save(finish(atmos(a,shaft=.42,mask=m,smoke=.02,origin=(.97,-.5),angle=128,spread=30,seed=seed,dn=130),bloom=.5,grain_amt=.012,contrast=.45,exposure=1.05,vig=.3),out)
if __name__=='__main__':
    for x in sys.argv[1:]: go(x,x+'.png')
