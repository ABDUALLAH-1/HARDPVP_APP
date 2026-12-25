from PIL import Image, ImageDraw, ImageFont; import numpy as np
from geo import HERE
im=Image.open('out/welcome/welcome-background.png').convert('RGB'); W,H=im.size; from scipy.ndimage import median_filter; a=median_filter(np.asarray(im).max(-1).astype(float),15)
# inner edge of the ring: walk out from the middle of the slot until it gets bright
cx,cy=425,473
for _ in range(3):
    def walk(dx,dy):
        for r in range(150,400):
            if a[int(cy+dy*r),int(cx+dx*r)]>60: return r
    l,r,u,d=walk(-1,0),walk(1,0),walk(0,-1),walk(0,1); cx+=(r-l)/2; cy+=(d-u)/2
R=min(l,r,u,d); print('2048 file: centre',cx,cy,'radius',(l+r)/2,(u+d)/2)
im.resize((1024,500),Image.LANCZOS).save('out/welcome/welcome-background-1024x500.png',optimize=True)
D=int(min(l+r,u+d)/2-4)*2; av=Image.open('out/bots/01-hardpvp.png').convert('RGB').resize((D,D),Image.LANCZOS); m=Image.new('L',(D*4,D*4)); ImageDraw.Draw(m).ellipse((0,0,D*4-1,D*4-1),fill=255); m=m.resize((D,D),Image.LANCZOS)
ex=im.copy(); ex.paste(av,(int(cx-D/2),int(cy-D/2)),m); d=ImageDraw.Draw(ex); f=ImageFont.truetype(HERE+'fonts/saira-bold-italic.ttf',92); g=ImageFont.truetype(HERE+'fonts/saira-semibold-normal.ttf',50)
d.text((838,480),'NewPlayer',font=f,fill=(255,255,255)); d.text((830,600),'Member 128',font=g,fill=(150,228,240)); ex.save('out/welcome/welcome-example.png',optimize=True)
s=.5; txt=f"""- Avatar: circle, centre x {cx*s:.0f}, y {cy*s:.0f}, diameter {D*s:.0f} (left {cx*s-D*s/2:.0f}, top {cy*s-D*s/2:.0f})
- Member name: left edge x 419, top y 240, about 46 px bold, white
- Second line, such as the member count: left edge x 415, top y 300, about 25 px, `#96E4F0`

Double every number for the 2048×1000 file."""
open('welcome_pos.txt','w').write(txt); print(txt)
