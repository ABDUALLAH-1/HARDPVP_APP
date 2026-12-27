from geo import *; import os, json, subprocess
os.makedirs('out/logo',exist_ok=True)
m=mark(); b=m.bounds; pad=20
def head(b,p,w): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{b[0]-p:.0f} {-b[3]-p:.0f} {b[2]-b[0]+2*p:.0f} {b[3]-b[1]+2*p:.0f}">'
def gx(i,x0,x1): return f'<linearGradient id="{i}" gradientUnits="userSpaceOnUse" x1="{x0:.0f}" x2="{x1:.0f}" y1="0" y2="0"><stop stop-color="#004AAD"/><stop offset="1" stop-color="#5DE0E6"/></linearGradient>'
h,r=wordmark(); hb=h.bounds; rb=r.bounds; wb=unary_union([h,r]).bounds
H=rb[3]-rb[1]; vg=f'<linearGradient id="t" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="{-(rb[3]-H*.25):.0f}" y2="{-(rb[3]-H*.85):.0f}"><stop stop-color="#5DE0E6"/><stop offset="1" stop-color="#004AAD"/></linearGradient>'
S={}
for n,f in(('gradient','url(#g)'),('white','#fff'),('black','#000')):
    S[f'mark-{n}']=head(b,0,0)+(gx('g',b[0],b[2]) if n=='gradient' else '')+f'<path fill="{f}" d="{svg(m,0)}"/></svg>'
    S[f'wordmark-{n}']=head(wb,0,0)+((gx('g',hb[0],hb[2])+vg) if n=='gradient' else '')+f'<path fill="{f}" d="{svg(h,0)}"/><path fill="{"url(#t)" if n=="gradient" else f}" fill-rule="evenodd" d="{svg(r,0)}"/></svg>'
S={k:v for k,v in S.items()}
for k,v in S.items(): open(f'out/logo/{k}.svg','w').write(v)
