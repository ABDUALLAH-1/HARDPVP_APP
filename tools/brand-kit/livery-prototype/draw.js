const DEEP='#004aad',ICE='#5de0e6',INK='#07090d',W='#ffffff',SL=.482;
const SZ={Left:[4167,1317],Right:[4167,1317],Front:[2084,1421],Back:[2084,1421],Top:[1930,4167]};
let seed=1;const rnd=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const R=(a,b)=>a+(b-a)*rnd(),pick=a=>a[rnd()*a.length|0];
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,t)=>{a=hex(a);b=hex(b);t=Math.max(0,Math.min(1,t));return'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('')};
let c;
const poly=(p,f)=>{c.beginPath();p.forEach(q=>c.lineTo(...q));c.closePath();c.fillStyle=f;c.fill()};
// ---- logo
const MP=B.mark.split(' ').map(s=>s.split(',').map(Number));
function mark(cx,cy,w,f){const s=w/1466;c.save();c.translate(cx-w/2,cy-889*s/2);c.scale(s,s);c.translate(-17,-255);
 if(f==='grad'){f=c.createLinearGradient(17,0,1483,0);f.addColorStop(0,'#0a5fd0');f.addColorStop(1,ICE)}poly(MP,f);c.restore()}
let WB;function word(cx,cy,w,f,hf){if(!WB){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.innerHTML='<path d="'+B.h+B.p+'"/>';document.body.append(s);WB=s.firstChild.getBBox()}
 const s=w/WB.width;c.save();c.translate(cx-w/2,cy+WB.height*s/2);c.scale(s,-s);c.translate(-WB.x,-WB.y);c.fillStyle=f;c.fill(new Path2D(B.p));c.fillStyle=hf||f;c.fill(new Path2D(B.h));c.restore();return WB.height*s}
function text(t,cx,cy,h,f,o={}){c.save();c.font=`${h/.7}px ${o.font||'Wide'}`;c.letterSpacing=(o.ls||0)*h+'px';c.textAlign='center';c.fillStyle=f;c.textBaseline='alphabetic';if(o.stroke){c.lineJoin='miter';c.miterLimit=3;c.strokeStyle=o.stroke;c.lineWidth=o.sw;c.strokeText(t,cx,cy+h/2)}c.fillText(t,cx,cy+h/2);const w=c.measureText(t).width;c.restore();return w}
// ---- paint tools
function brush(x,y,L,w,a,col,dry=.35){c.save();c.translate(x,y);c.rotate(a);c.fillStyle=col;const n=Math.max(6,w/5|0),bend=R(-.06,.06)*L;let e0=0,e1=0;
 for(let i=0;i<n;i++){const v=(i/n-.5)*w;e0=e0*.72+R(-1,1)*L*.09;e1=e1*.72+R(-1,1)*L*.16;const edge=Math.abs(i/n-.5)*2;if(rnd()<dry*edge*edge)continue;
  const x0=e0,x1=L+e1,h=w/n*1.25*R(.7,1.15);c.beginPath();c.moveTo(x0,v);c.quadraticCurveTo((x0+x1)/2,v+bend,x1,v);c.lineTo(x1-R(0,L*.05),v+h);c.quadraticCurveTo((x0+x1)/2,v+h+bend,x0,v+h);c.fill();
  if(rnd()<dry*.8){const g=x1+R(.01,.05)*L;c.fillRect(g,v,R(.02,.13)*L,h*.7)}}c.restore()}
function fang(x,y,L,w,a,curl){c.save();c.translate(x,y);c.rotate(a);const N=40,t=[],b=[];for(let i=0;i<=N;i++){const s=i/N,py=curl*L*(Math.sin(s*3.6)*.16-s*s*.18),hw=w*Math.pow(s,.55)*Math.pow(1-s,1.05)*1.55;t.push([s*L,py-hw]);b.unshift([s*L,py+hw*.75])}
 c.beginPath();[...t,...b].forEach(q=>c.lineTo(...q));c.fill();const at=s=>[s*L,curl*L*(Math.sin(s*3.6)*.16-s*s*.18)];c.restore();return s=>{const[p,q]=at(s);return[x+p*Math.cos(a)-q*Math.sin(a),y+p*Math.sin(a)+q*Math.cos(a)]}}
// hand-drawn torn licks, 100 long, tips to the rear
const LICK=['M0,38 C16,14 34,5 52,4 C64,2 75,-6 82,-24 C86,-12 84,-3 79,4 C87,2 95,-5 101,-16 C102,3 91,14 77,17 C84,20 91,19 97,15 C86,29 66,28 50,21 C34,15 15,22 0,38Z',
'M0,16 C20,0 40,-7 58,-5 C52,-11 45,-15 34,-16 C56,-20 72,-12 80,-5 C88,-7 95,-13 101,-23 C101,-3 90,10 75,11 C62,12 56,6 44,7 C28,7 14,10 0,16Z',
'M0,30 C9,9 27,0 46,2 C41,-6 43,-15 51,-24 C51,-11 60,-4 70,-5 C81,-7 90,-15 95,-30 C103,-7 93,12 73,14 C79,18 85,18 91,15 C79,29 58,25 44,16 C28,10 11,16 0,30Z',
'M0,10 C22,-6 48,-9 70,-4 C80,-4 90,-8 100,-15 C96,-4 88,4 76,6 C84,9 90,9 96,8 C82,17 64,12 52,7 C36,2 18,4 0,10Z'];
function flame(x,y,L,k,a,col,t=1){c.save();c.translate(x,y);c.rotate(a);c.scale(L/100,L/100*t);c.fillStyle=col;c.fill(new Path2D(LICK[k]));c.restore()}
const noise=(x,y)=>Math.sin(x*.0031+y*.0017)*.5+Math.sin(x*.0013-y*.0042+2)*.5;
// ---- one paint per livery, on the car unrolled: x runs front to rear (front face below 0, tailgate above 4167), y runs from the roof centre (-965) down
const X0=-1150,X1=5350,Y0=-1050,Y1=1480;
const fill=f=>{c.fillStyle=f;c.fillRect(X0,Y0,X1-X0,Y1-Y0)};
const PAINT={
1(){fill(INK);
 const edge=y=>1500+(1317-y)*.95;
 const blues=['#03225a','#06398a',DEEP,DEEP,'#0b5fd6','#1c78ee'];
 for(let i=0;i<620;i++){const y=R(Y0,Y1),e=edge(y)+R(-260,260);const x=R(e,X1);if(i<200)brush(x,y,R(500,1000),R(90,190),-.38+R(-.1,.1),pick(['#03225a','#06398a',DEEP]),.3);
  else brush(x,y,R(180,620),R(26,105),pick([-.38,-.38,-.38,1.1])+R(-.12,.12),pick(blues.concat(rnd()<.35?['#3fa4f2',ICE]:[])),.6)}
 // black rips through the blue
 [[1700,1010,1500,120],[2050,1290,900,80],[1950,640,1500,90],[2500,60,1500,120],[3300,900,800,60],[4250,900,800,60],[4300,300,800,90],[2600,-420,1500,130]].forEach(([x,y,L,w])=>{for(let k=0;k<3;k++)brush(x+R(-60,60),y+R(-20,20),L*R(.8,1.05),w,-.4,INK,.5)});
 [[2150,1010,620,0,-.52,1],[2230,1215,640,3,-.2,1.2],[2580,1030,520,2,-.28,.9],[2560,760,560,1,-.3,1],[2990,690,430,0,-.3,.9],[2840,1215,360,3,-.16,1.3],[3500,840,360,1,-.2,1],[3720,1130,420,1,-.28,1],[3420,330,460,3,-.62,1.2],[3760,560,360,3,-.4,1],[4230,1130,560,1,-.3,1],[4260,520,460,3,-.5,1],
  [470,640,760,3,.08,1.1],[1010,900,300,1,.05,1],[1010,1215,330,0,-.12,.8],[1180,1262,420,3,-.02,.7],[1560,1262,440,1,-.08,.6],
  [3480,-420,520,2,-.3,1],[3330,-120,480,1,-.3,1],[-840,1120,480,3,-.14,1.2],[-420,660,380,1,-.1,1],[-600,1330,480,0,.05,.7]].forEach(a=>flame(a[0],a[1],a[2],a[3],a[4],W,a[5]))},
2(){fill(INK);},
3(){fill(INK);const cx=3262,cy=1120,rs=[0,330,470,640,850,1110,1430,1820,2280,2800,3400],n=30,pt=[];
 const off=Array.from({length:n},()=>R(-.075,.075));
 rs.forEach((r,i)=>{pt[i]=[];for(let k=0;k<n;k++){const a=k/n*6.283+off[k]+R(-.045,.045)*(i>1),q=r*(1+R(-.13,.13)*(i>1));pt[i][k]=[cx+Math.cos(a)*q*1.18,cy+Math.sin(a)*q]}});
 for(let i=1;i<rs.length-1;i++)for(let k=0;k<n;k++){const a=pt[i][k],b=pt[i][(k+1)%n],d=pt[i+1][k],e=pt[i+1][(k+1)%n];(rnd()<.5?[[a,b,d],[b,e,d]]:[[a,e,d],[a,b,e]]).forEach(t=>{
  const m=[(t[0][0]+t[1][0]+t[2][0])/3,(t[0][1]+t[1][1]+t[2][1])/3],dist=Math.hypot((m[0]-cx)/1.18,m[1]-cy)/2000*(m[0]<cx?1.12:.72);
  if(rnd()<(dist-.42)*1.75)return;const sh=dist<.25?.965:.965-dist*.33*rnd();const s=t.map(q=>[m[0]+(q[0]-m[0])*sh,m[1]+(q[1]-m[1])*sh]);
  let v=1-dist*1.05+R(-.34,.3),col=v>.88?mix(ICE,W,(v-.88)*4):v>.5?mix('#1273dd',ICE,(v-.5)/.38):v>.2?mix(DEEP,'#1273dd',(v-.2)/.3):mix('#04173a',DEEP,v/.2);if(rnd()<.045)col=W;
  const gr=c.createLinearGradient(...s[0],...s[2]);gr.addColorStop(0,col);gr.addColorStop(1,mix(col,'#021029',R(.12,.5)));poly(s,gr)})}
 for(let i=0;i<70;i++){const u=rnd(),x=-60-u*560,y=1390-Math.pow(rnd(),1.4)*(560-u*380),a=R(-.55,-.1),L=R(90,300),w=R(14,46);c.save();c.translate(x,y);c.rotate(a);poly([[-L*.5,0],[L*.1,-w],[L*.6,w*.2],[-L*.1,w*.7]],pick([ICE,'#1273dd','#1273dd',DEEP,DEEP,'#04173a',W]));c.restore()}
 // long splinters thrown forward
 for(let i=0;i<26;i++){const a=Math.PI+R(-.28,.62),r=R(1500,2700),L=R(180,520),w=R(7,24),p=[cx+Math.cos(a)*r*1.18,cy+Math.sin(a)*r],u=[Math.cos(a),Math.sin(a)];
  if(p[0]>1230&&p[0]<2500&&p[1]>450)continue;poly([[p[0]-u[0]*L*.3,p[1]-u[1]*L*.3],[p[0]-u[1]*w,p[1]+u[0]*w],[p[0]+u[0]*L,p[1]+u[1]*L],[p[0]+u[1]*w,p[1]-u[0]*w]],pick([ICE,W,'#1273dd','#1273dd',DEEP]))}},
4(){fill('#f3f6f9');
 const edge=x=>1165-Math.max(0,x-900)*.025-Math.max(0,x-2560)*.72;
 const pass=(col,dy,n,w,L)=>{for(let i=0;i<n;i++){const x=X0+(X1-X0)*(i/n)+R(-60,60),e=edge(x);brush(x-L/2,e+(x>2560?L*.26:0)+dy+R(-28,28),L*R(.7,1.2),w*R(.7,1.2),x>2560?-.6:-.05,col,.75)}};
 pass(ICE,-95,42,75,620);pass('#0b62d8',-30,48,90,640);pass(DEEP,30,54,120,700);
 for(let r=0;r<16;r++)for(let i=0;i<44;i++){const x=X0+(X1-X0)*(i/44)+R(-70,70),y=edge(x)+(x>2560?330:150)+r*115;if(y<Y1+200)brush(x-330,y,R(560,820),R(130,190),x>2560?-.6:-.05,INK,.25)}
 for(let i=0;i<34;i++){const x=R(2300,X1);brush(x,edge(x)+R(190,900),R(200,560),R(8,34),-.6,pick([DEEP,'#0b62d8',ICE,'#12203a','#12203a']),.8)}
 },
5(){fill(INK);}
};
// slanted band that leans like the H in the logo on both sides of the car
const slant=(x,w,y0,y1,f,s=1)=>poly([[x-(y0-660)*SL*s,y0],[x+w-(y0-660)*SL*s,y0],[x+w-(y1-660)*SL*s,y1],[x-(y1-660)*SL*s,y1]],f);
const grad=(x0,x1,...st)=>{const q=c.createLinearGradient(x0,0,x1,0);st.forEach((s,i)=>q.addColorStop(i/(st.length-1),s));return q};
function unroll(n,v,[w,h]){const go=(m,clip)=>{c.save();if(clip){c.beginPath();c.rect(...clip);c.clip()}c.transform(...m);seed=n*977+5;PAINT[n]();c.restore()};
 if(v==='Left')go([1,0,0,1,0,0]);if(v==='Right')go([-1,0,0,1,w,0]);
 if(v==='Top'){go([0,-1,-1,0,150,4167],[0,0,966,h]);go([0,-1,1,0,1780,4167],[965,0,965,h])}
 if(v==='Back'){go([1,0,0,1,-4037,50],[0,0,1043,h]);go([-1,0,0,1,6121,50],[1042,0,1042,h])}
 if(v==='Front'){go([-1,0,0,1,130,50],[0,0,1043,h]);go([1,0,0,1,1954,50],[1042,0,1042,h])}}
const roof=f=>{c.save();c.translate(965,1290);c.rotate(Math.PI);f();c.restore()};
const WG=()=>W;
function plateSide(v,f,o={}){ // the tailgate: name under the plate, call sign beside it
 word(1042,965,o.w||600,f,o.h);text('!mod',610,722,74,o.t||f);text('STAFF',1480,722,74,o.t||f)}
const ART={
1(v,M){if(v==='Left'||v==='Right'){const x=M(1720);mark(x,690,330,'grad');word(x,920,560,W);text('STAFF TEAM',x,1090,54,ICE,{ls:.1});text('!mod',M(3530),620,76,W,{stroke:INK,sw:24})}
 if(v==='Top'){mark(965,3420,720,'grad');roof(()=>{word(0,-60,860,W);text('STAFF TEAM',0,175,76,ICE,{ls:.1})})}
 if(v==='Back')plateSide(v,W,{h:ICE})},
2(v,M){const G=['#003a8c','#0a5fd0',ICE];
 if(v==='Left'||v==='Right'){const s=v==='Left'?1:-1;
  // bands get closer and thinner towards the nose
  const bands=[[4040,520,G[0]],[3700,250,DEEP],[3440,170,'#0a5fd0'],[3280,64,ICE]];bands.forEach(([x,w,f])=>slant(M(x)-w/2,w,-100,1400,f));
  [[1010,120,DEEP],[880,54,'#0a5fd0'],[790,26,ICE],[725,12,W]].forEach(([x,w,f])=>slant(M(x)-w/2,w,-100,1400,f));
  const hx=M(2560);mark(hx,868,1130,v==='Left'?'grad':'grad');
  const wx=M(1650);word(wx,760,600,W);text('STAFF',wx,985,124,W);
  slant(M(3035)-9,18,-100,1400,W);text('!mod',M(3700),700,78,W);
  const yy=1212;c.fillStyle=grad(M(1130),M(2900),ICE,DEEP);c.fillRect(Math.min(M(1100),M(2900)),yy,1800,26)}
 if(v==='Top'){[[0,620,G[0]],[620,170,'#0a5fd0'],[830,40,ICE]].forEach(([y,h,f])=>{poly([[0,y+0],[1930,y-0],[1930,y+h],[0,y+h]].map(([x,yy])=>[x,yy+(x-965)*.482*.6]),f)});
  mark(965,3440,1040,'grad');[[-880,90],[-760,34],[790,34],[850,90]].forEach(([x,w])=>poly([[965+x,3000],[965+x+w,3000],[965+x+w-560*SL,4167],[965+x-560*SL,4167]],DEEP));
  roof(()=>{word(0,-40,900,W);text('STAFF',0,240,150,ICE,{ls:.06})})}
 if(v==='Back'){[[-60,300,G[0]],[290,80,'#0a5fd0'],[410,26,ICE],[1690,26,ICE],[1750,80,'#0a5fd0'],[1870,420,G[0]]].forEach(([x,w,f])=>slant(x,w,-50,1450,f));plateSide(v,W)}
 if(v==='Front'){[[80,240,G[0]],[370,70,'#0a5fd0'],[480,22,ICE],[1580,22,ICE],[1645,70,'#0a5fd0'],[1760,300,G[0]]].forEach(([x,w,f])=>slant(x,w,-50,1450,f))}},
3(v,M){if(v==='Left'||v==='Right'){const x=M(1700);word(x,800,740,W);text('STAFF',x,1040,128,W,{ls:.08});mark(M(1090),600,200,'grad');text('!mod',M(3590),640,76,INK,{stroke:W,sw:26})}
 if(v==='Top'){mark(965,3420,760,W);roof(()=>{text('STAFF',0,0,168,W,{ls:.05})})}
 if(v==='Back'){word(1042,965,620,W);c.globalCompositeOperation='source-over';text('!mod',610,722,78,W,{stroke:INK,sw:30});text('STAFF',1480,722,78,W,{stroke:INK,sw:30})}},
4(v,M){if(v==='Left'||v==='Right'){word(M(1880),765,1040,INK,DEEP);text('STAFF TEAM',M(1880),1130,62,W,{ls:.16});text('!mod',M(3590),660,76,W)}
 if(v==='Top'){mark(965,3420,860,'grad');roof(()=>{word(0,-40,900,INK,DEEP);text('STAFF TEAM',0,205,76,DEEP,{ls:.08})})}
 if(v==='Back')plateSide(v,W,{h:ICE})},
5(v,M){const L=v==='Left',cell=300,rows=[[575,745],[745,915]];
 if(L||v==='Right'){for(let i=-1;i<15;i++)rows.forEach(([a,b],r)=>{const x=i*cell;const w=x<900?cell*Math.max(0,(x+300)/1200):cell;if(w>8)slant(x<900?M(x+cell/2)-w/2:M(x+cell/2)-cell/2,w,a,b,(i+r)&1?ICE:DEEP)});
  c.fillStyle=W;c.fillRect(0,553,4167,14);c.fillRect(0,923,4167,14);
  const x=M(2070);text('STAFF',M(2330),1062,136,W,{ls:.1});word(M(1640),1062,520,W);
  const mx=M(1690);poly([[mx-300+745*0+70,560],[mx+370,560],[mx+230,930],[mx-370,930]],INK);mark(mx,745,470,'grad');text('!mod',M(3830),1035,70,W);
  c.fillStyle=DEEP;c.fillRect(0,-100,4167,140)}
 if(v==='Top'){for(let i=0;i<8;i++){const y=1980+i*0;poly([[0,60+i*0]],INK)}
  for(let r=0;r<2;r++)for(let i=-1;i<8;i++)poly([[i*280+0,380+r*150],[i*280+280,380+r*150],[i*280+280-72,530+r*150],[i*280-72,530+r*150]],(i+r)&1?ICE:DEEP);
  [[2960,120,DEEP],[3140,84,'#0a5fd0'],[3290,48,ICE],[3400,22,W]].forEach(([y,h,f])=>[1,-1].forEach(s=>poly([[965,y+480],[965+s*965,y],[965+s*965,y+h],[965,y+480+h]],f)));
  poly([[470,2950],[1460,2950],[1460,3300],[965,3546],[470,3300]],INK);mark(965,3270,600,'grad');roof(()=>{text('STAFF',0,20,168,W,{ls:.05})})}
 if(v==='Back'){for(let i=-6;i<9;i++)[1,-1].forEach(s=>{const y=i*220;poly([[1042,y],[1042+s*1042,y+720],[1042+s*1042,y+830],[1042,y+110]],i&1?ICE:DEEP)});
  c.fillStyle=INK;c.fillRect(0,855,2084,225);c.fillRect(300,640,1484,165);c.fillStyle=W;c.fillRect(0,843,2084,12);c.fillRect(0,1080,2084,12);plateSide(v,W,{w:530})}
 if(v==='Front'){for(let i=0;i<8;i++)[1,-1].forEach(s=>{const y=880+i*150;poly([[1042,y+260],[1042+s*1042,y-260],[1042+s*1042,y-185],[1042,y+335]],i&1?ICE:DEEP)})}}
};
function render(n,v){const s=SZ[v],k=document.createElement('canvas');[k.width,k.height]=s;c=k.getContext('2d');unroll(n,v,s);ART[n](v,v==='Right'?x=>4167-x:x=>x);return k.toDataURL('image/png')}
