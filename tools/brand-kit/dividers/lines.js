/* The three extra divider lines, drawn on a 1200 by 80 board. t runs from 0 to 1 and loops. */
const W=1200,H=80,SL=.481,TAU=Math.PI*2;
const MARK=new Path2D('M639 1143L762 887L557 887L432 1143L17 1143L444 255L862 255L737 517L848 708L1067 255L1483 255L1056 1143Z');
const img=n=>{const i=new Image();i.src=n;return i};
const leather=img('leather.jpg'),word=img('wordmark-white.svg'),R=['bronze_3','silver_3','gold_3','platinum_3','diamond_3','master_3','hardinet'].map(n=>img(`hp_${n}.png`));
const RC=['#e08f55','#cbd5de','#ffc83d','#34bf95','#8b4df2','#e32645','#5de0e6'];
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)},bump=(x,w)=>Math.exp(-(x*x)/(w*w));
const grad=(c,a='#1a78f2',b='#5de0e6')=>{const g=c.createLinearGradient(0,0,W,0);g.addColorStop(0,a);g.addColorStop(1,b);return g};
/* a leaning slab from x0 to x1 (measured at mid height), y0 to y1 */
const slab=(c,x0,x1,y0,y1)=>{const k=y=>(H/2-y)*SL;c.beginPath();c.moveTo(x0+k(y0),y0);c.lineTo(x1+k(y0),y0);c.lineTo(x1+k(y1),y1);c.lineTo(x0+k(y1),y1);c.closePath()};
const mark=(c,x,y,h,fill,g0='#1a78f2',g1='#5de0e6')=>{c.save();c.translate(x,y);const s=h/888;c.scale(s,s);c.translate(-750,-699);if(!fill){fill=c.createLinearGradient(17,1143,1483,255);fill.addColorStop(0,g0);fill.addColorStop(1,g1)}c.fillStyle=fill;c.fill(MARK);c.restore()};
const star=(c,x,y,r,rot,fill)=>{c.save();c.translate(x,y);c.rotate(rot);c.beginPath();for(let i=0;i<10;i++){const q=i%2?r*.42:r,a=i*Math.PI/5-Math.PI/2;c.lineTo(q*Math.cos(a),q*Math.sin(a))}c.closePath();c.fillStyle=fill;c.fill();c.restore()};
const glow=(c,x,y,rx,ry,col,a)=>{if(a<=0)return;c.save();c.globalCompositeOperation='lighter';c.globalAlpha=a;c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()};
const plate=(c,f)=>{c.save();slab(c,20,1180,0,H);c.clip();c.drawImage(leather,0,0,W,H);f();c.restore()};

/* A thin blade. No box: it sits straight on the chat, like a cut. */
function blade(c,t){
  const hit=bump(((t-.5+1.5)%1)-.5,.13);
  const wing=s=>{c.beginPath();c.moveTo(600+s*78,33);c.lineTo(600+s*78,47);c.lineTo(600+s*600,40);c.closePath()};
  for(const s of[-1,1]){c.save();wing(s);c.fillStyle=grad(c,'#0a3270','#1b5a75');c.fill();c.clip();
    const x=600+s*(620-545*sm(.02,.5,t)),a=t<.52?1:0;glow(c,x,40,190,60,'#1d5c92',a*sm(0,.08,t));glow(c,600+s*78,40,60+220*hit,60,'#1d5c92',hit*.2);c.restore();
    /* two loose shards beside the H */
    c.fillStyle=s<0?'#0d4390':'#247a8e';const o=12*hit;slab(c,600+s*(64+o)-4,600+s*(64+o)+4,16,64);c.fill()}
  mark(c,600,40,58+6*hit,null,'#0d4390','#2a8a9c');
  if(hit>.02){c.save();c.globalAlpha=hit*.55;mark(c,600,40,58+6*hit,null,'#2f7fd0','#63b9c6');c.restore()}
}
/* The climb: light walks from Bronze to HARDINET and each rank it reaches stays on. */
function ranks(c,t){plate(c,()=>{
  const head=-40+1290*sm(0,.66,t),off=1-sm(.86,.99,t),X=i=>96+i*168;
  for(let i=0;i<6;i++)for(let k=0;k<5;k++){const x=X(i)+50+k*17,on=sm(-6,10,head-x)*off;c.fillStyle='#232a33';slab(c,x-5,x+5,27,53);c.fill();c.globalAlpha=on;c.fillStyle=RC[i+(k>2?1:0)];c.fill();c.globalAlpha=1}
  R.forEach((r,i)=>{const x=X(i),d=head-x,on=sm(-10,25,d)*off,pop=bump(d-30,55)*off,last=i==6,z=(last?76:62)*(1+.14*pop);
    glow(c,x,40,75+40*pop,52,RC[i],on*.35+pop*.45);c.globalAlpha=.32+.68*on;if(r.complete)c.drawImage(r,x-z/2,40-z/2,z,z);c.globalAlpha=1});
  glow(c,head,40,70,60,'#9fd8ff',.4*off*(head<1150?1:0));
})}
/* Tape: a solid gradient strip with the name running through it. */
function tape(c,t){c.save();slab(c,20,1180,4,76);c.clip();c.fillStyle=grad(c,'#0a55d6','#5de0e6');c.fillRect(0,0,W,H);
  const P=300;for(let x=-P+((t*P)%P);x<W+P;x+=P){c.save();c.beginPath();c.rect(x,0,P,H);
    const ww=151;c.globalCompositeOperation='source-over';if(word.complete)c.drawImage(dark(),x,10,ww,60);
    for(let k=0;k<6;k++){c.fillStyle='#05070a';const b=x+178+k*21;slab(c,b-5,b+5,23,57);c.fill()}c.restore()}
  c.restore();c.fillStyle='#05070a';slab(c,20,1180,4,8);c.save();c.globalAlpha=.35;c.fill();slab(c,20,1180,72,76);c.fill();c.restore()}
let dk;function dark(){if(dk)return dk;const k=document.createElement('canvas');k.width=448;k.height=176;const c=k.getContext('2d');c.drawImage(word,0,0,448,176);c.globalCompositeOperation='source-in';c.fillStyle='#05070a';c.fillRect(0,0,448,176);return dk=k}


/* name: draw, frames at 25 per second, moment used for the still */
const LINES={'rank-climb':[ranks,105,.8],tape:[tape,80,0],blade:[blade,80,.5]};
const ready=Promise.all([leather,word,...R].map(i=>i.decode()));
/* One frame as a PNG. GIF pixels are on or off, so edges are blended into Discord's dark grey first. */
const shot=async(n,t,gif)=>{await ready;const k=document.createElement('canvas');k.width=W;k.height=H;const c=k.getContext('2d');LINES[n][0](c,t);
  if(gif){const d=c.getImageData(0,0,W,H),p=d.data,m=[49,51,56];for(let i=0;i<p.length;i+=4){const a=p[i+3]/255;for(let q=0;q<3;q++)p[i+q]=p[i+q]*a+m[q]*(1-a);p[i+3]=a>.4?255:0}c.putImageData(d,0,0)}
  return k.toDataURL('image/png').split(',')[1]};
