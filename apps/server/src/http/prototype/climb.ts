// PROTOTYPE, throwaway. The seven levels as one stage: the level you are on is open, and winning pushes you into the next.
import { HARDINET_BARS, STREAK_FROM, barsAt, rankOf } from '@hardpvp/shared';
import { icon, levels } from './facts.ts';

/** Every number of bars there is and the rank that belongs to it, from the real rank maths. */
const climb = {
  streak: STREAK_FROM,
  silver: barsAt('silver', 1),
  intro: [0, barsAt('silver', 1), barsAt('gold', 1), barsAt('platinum', 1) - 2],
  ranks: Array.from({ length: HARDINET_BARS + 1 }, (_, bars) => {
    const { level, tier, label, filled, size, next } = rankOf({ bars, played: 99, place: 1 });
    return { level, tier, label, filled, size, next: next && `${next.bars} ${next.bars === 1 ? 'win' : 'wins'} to ${next.label}` };
  }),
};

export const css = `
.cl{--h:clamp(350px,calc(100svh - 215px),540px);--pad:calc(var(--h)*.1247);--shut:clamp(86px,7.6vw,116px);--ease:cubic-bezier(.3,.9,.25,1);container-type:inline-size;margin-top:40px;overflow:clip;background:#003a8c}
.cl ol{list-style:none;display:flex;height:var(--h);margin:0 calc(var(--pad)*-1);padding:0;transform:skewX(-14deg)}
.cl li{--w:var(--shut);--shift:0px;position:relative;flex:0 0 var(--w);min-width:0;overflow:hidden;background:var(--f);transition:flex-grow .6s var(--ease)}
.cl li:first-child{--w:calc(var(--shut) + var(--pad));--shift:calc(var(--pad)/2)}
.cl li:last-child{--w:calc(var(--shut) + var(--pad));--shift:calc(var(--pad)/-2)}
.cl li.open{flex-grow:1}
.cl li::before{content:"";position:absolute;inset:0 38% 0 26%;background:var(--g);opacity:0;transition:opacity .4s}
.cl li.open::before{opacity:.62}
.cl .flash{position:absolute;z-index:2;inset:0 auto 0 0;width:130px;background:#fff;opacity:0;pointer-events:none}
.cl li>button{position:absolute;z-index:1;inset:0;width:100%;border:0;padding:0;background:none;color:#fff;font:660 clamp(13px,1.05vw,15px)/1.2 Saira,system-ui,sans-serif;cursor:pointer;transition:background-color .15s,opacity .2s}
.cl li>button:hover{background:var(--g)}
.cl li>button:focus-visible{outline-offset:-6px}
.cl li>button span{display:grid;justify-items:center;gap:12px;transform:translateX(var(--shift)) skewX(14deg)}
.cl li>button img{width:calc(var(--shut)*.74);height:auto;transition:filter .3s}
.cl li.ahead>button img{filter:saturate(.45) brightness(.62)}
.cl li.open>button{pointer-events:none}.cl li.open>button span{opacity:0}
.cl .pan{position:absolute;left:50%;top:0;height:100%;width:calc(100cqw - var(--shut)*6);transform:translateX(calc(-50% + var(--shift))) skewX(14deg);display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1fr);gap:clamp(18px,2.6cqw,48px);align-items:center;padding:0 clamp(30px,3.6cqw,90px);opacity:0;visibility:hidden;transition:opacity .15s,visibility 0s .15s}
.cl li.open .pan{opacity:1;visibility:visible;transition:opacity .25s .16s}
.cl .badge{position:relative;display:grid;justify-items:center}
.cl .badge img{width:min(100%,calc(var(--h)*.78));height:auto;filter:drop-shadow(0 16px 26px rgb(0 0 0/.45))}
.cl .badge i{position:absolute;left:50%;top:50%;width:26px;height:12px;margin:-6px -13px;background:var(--l);clip-path:polygon(40% 0,100% 0,60% 100%,0 100%);pointer-events:none}
.cl h3{margin:0;font-size:min(5.1cqw,calc(10cqw - 56px),96px);line-height:.95;font-weight:800;font-style:italic;font-stretch:116%;letter-spacing:-.01em}
.cl li:last-child .pan{grid-template-columns:minmax(0,.7fr) minmax(0,1fr)}.cl li:last-child h3{font-size:min(4.5cqw,calc(9cqw - 48px),88px)}
.cl h3 span{display:block;min-height:.95em}
.cl .bars{display:flex;gap:3px;height:clamp(20px,2cqw,30px);margin:22px 0 12px}
.cl .bars i{flex:1;margin-right:-6px;background:rgb(0 0 0/.42);clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);overflow:hidden}
.cl .bars i::before{content:"";display:block;height:100%;background:#fff;transform:scaleX(0);transform-origin:0 0;transition:transform .28s ease-out}
.cl .bars i.full::before{transform:none}
.cl .pan p{margin:0;font-size:clamp(17px,1.5cqw,21px);font-weight:600}
.deck{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px clamp(24px,3.4vw,56px);align-items:center;padding:24px var(--edge) 0}
.deck .hit{display:flex;gap:2px}
.deck button{border:0;cursor:pointer;font-family:inherit;padding-inline:clamp(30px,2.9vw,46px)}
.deck button:active{translate:0 2px}
.deck .lose{background:#27303c;color:#fff}.deck .ten{background:#004aad;color:#fff}
.deck .lose:hover,.deck .lose:focus-visible,.deck .ten:hover,.deck .ten:focus-visible{background:#5de0e6;color:#000}
.deck p{margin:0;min-height:1.4em;font-size:19px;line-height:1.4;font-weight:660}
.deck label{display:inline-flex;align-items:center;gap:10px;margin-top:4px;font-size:16px;color:rgb(255 255 255/.8);cursor:pointer}
.deck input{width:18px;height:18px;margin:0;accent-color:#5de0e6}
@media(max-width:900px){
.deck{grid-template-columns:minmax(0,1fr)}.deck .say2{grid-row:1}
.cl{margin-top:28px}
.cl ol{display:flex;flex-direction:column;height:calc(6*50px + 262px);margin:0;transform:none}
.cl li:nth-child(n){--w:50px;--shift:0px}
.cl li::before{inset:0 16% 0 44%;transform:skewX(-14deg)}
.cl li>button span{transform:none;grid-template-columns:44px 1fr;justify-items:start;align-items:center;gap:14px;padding:0 var(--edge);font-size:17px}
.cl li>button img{width:40px}
.cl .pan{inset:0 auto auto 0;width:100%;height:262px;transform:none;grid-template-columns:118px minmax(0,1fr);gap:20px;padding:0 var(--edge)}
.cl li:nth-child(n) .pan{grid-template-columns:118px minmax(0,1fr)}.cl li:nth-child(n) h3{font-size:clamp(28px,10vw,60px)}.cl .flash{transform:skewX(-14deg)}
.deck{position:sticky;bottom:0;z-index:3;background:#000;padding-top:14px;padding-bottom:14px}
.deck .hit{display:grid;grid-template-columns:1fr 1fr;gap:8px 0}.deck .hit .ten{grid-column:1/-1}.deck .hit .go{justify-content:center;padding:12px 14px}
.deck p{min-height:2.8em;font-size:17px}
}
@media(prefers-reduced-motion:reduce){.cl *,.cl *::before{transition:none!important}}
`;

export const body = `<div class="cl"><ol>${levels
  .map(
    (l, i) => `<li data-level="${l.level}" class="${i ? 'ahead' : 'open'}" style="--f:${l.field};--g:${l.band};--l:${l.light}"><i class="flash"></i>
<button type="button" aria-label="Start from ${l.label}"><span><img src="${icon(l.level)}" alt="">${l.label}</span></button>
<div class="pan"><div class="badge"><img src="${icon(l.level, 1)}" alt=""></div><div><h3></h3><div class="bars" aria-hidden="true"></div><p></p></div></div></li>`,
  )
  .join('')}</ol></div>
<div class="deck"><div class="hit"><button type="button" class="go win">Win a match</button><button type="button" class="go lose">Lose a match</button><button type="button" class="go ten">Play 10 matches</button></div>
<div class="say2"><p role="status">Press a button and see how far you get.</p><label><input type="checkbox"> My opponent is a whole level above me</label></div></div>`;

export const script = `
{const C=${JSON.stringify(climb)},stage=document.querySelector('.cl'),deck=document.querySelector('.deck'),cols=[...stage.querySelectorAll('li')],top=C.ranks.length-1;
const told=deck.querySelector('p'),above=deck.querySelector('input'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,wait=ms=>new Promise(r=>setTimeout(r,ms));
let bars=0,streak=0,run=0;
const move=(el,frames,ms,easing='cubic-bezier(.2,.8,.3,1)')=>calm?null:el.animate(frames,{duration:ms,easing});
const burst=(box,n)=>{if(calm)return;for(let i=0;i<n;i++){const s=box.appendChild(document.createElement('i')),a=i/n*6.283+Math.random()*.3,d=130+Math.random()*190;
s.animate([{transform:'rotate('+a+'rad) translateX(40px) scale(1.5)',opacity:1},{transform:'rotate('+a+'rad) translateX('+d+'px) scale(.4)',opacity:0}],{duration:600+Math.random()*350,easing:'cubic-bezier(.1,.7,.3,1)',fill:'forwards'}).onfinish=()=>s.remove()}};
const show=(to,was)=>{const r=C.ranks[to],old=was==null?null:C.ranks[was],at=cols.findIndex(c=>c.dataset.level===r.level),col=cols[at],up=was!=null&&to>was;
cols.forEach((c,i)=>{c.classList.toggle('open',i===at);c.classList.toggle('ahead',i>at);c.querySelector('button').toggleAttribute('aria-current',i===at)});
const box=col.querySelector('.bars'),img=col.querySelector('.badge img'),name=col.querySelector('h3'),moved=!old||old.label!==r.label;
col.querySelector('.pan p').textContent=r.next||'You are one of the ten best players';
if(moved||box.children.length!==r.size){img.src='prototype/'+r.level+'-'+(r.tier||3)+'.svg';name.replaceChildren(...r.label.split(' ').map(t=>Object.assign(document.createElement('span'),{textContent:t})));
box.innerHTML='<i></i>'.repeat(r.size);if(!up)[...box.children].forEach((b,i)=>b.classList.toggle('full',i<r.filled));void box.offsetWidth}
[...box.children].forEach((b,i)=>b.classList.toggle('full',i<r.filled));
if(!old)return;
if(up&&!moved)move(img,[{transform:'none'},{transform:'scale(1.07)'},{transform:'none'}],260);
if(up&&moved)move(col.querySelector('.flash'),[{transform:'translateX(-140px)',opacity:.85},{transform:'translateX('+(stage.clientWidth)+'px)',opacity:.1}],520,'ease-in');
if(moved&&up){move(img,[{transform:'scale(.45)',opacity:0},{transform:'scale(1.16)',opacity:1,offset:.55},{transform:'none'}],560);move(name,[{transform:'translateX(-26px)',opacity:0},{transform:'none',opacity:1}],380);burst(col.querySelector('.badge'),old.level===r.level?14:34)}
else if(!up&&to!==was)move(img,[{transform:'none'},{transform:'translateX(-9px)'},{transform:'translateX(7px)'},{transform:'none'}],240,'linear')};
const play=won=>{const hard=above.checked,from=bars,before=C.ranks[from];let why;
if(won){streak++;const hot=streak>=C.streak,gain=1+hot+hard;bars=Math.min(top,bars+gain);why=from===top?'Still one of the ten best.':gain===1?'One bar for the win.':gain+' bars: one for the win'+(hot?', one for '+streak+' wins in a row':'')+(hard?', one for beating a higher level':'')+'.'}
else{streak=0;const safe=hard||bars<C.silver;if(!safe)bars--;why=safe?(hard?'Losing to a higher level costs nothing.':'Nothing is lost in Bronze.'):'One bar lost.'}
const now=C.ranks[bars];show(bars,from);return(now.label!==before.label?(bars>from?'Up to ':'Down to ')+now.label+'. ':'')+why};
const once=won=>{run++;told.textContent=play(won)};
deck.querySelector('.win').onclick=()=>once(true);deck.querySelector('.lose').onclick=()=>once(false);
deck.querySelector('.ten').onclick=async()=>{const me=++run,start=C.ranks[bars].label;let wins=0;streak=0;
for(let n=1;n<=10;n++){const won=Math.random()<.68;wins+=won;play(won);told.textContent='Match '+n+' of 10: '+(won?'won':'lost');await wait(calm?120:480);if(me!==run)return}
const end=C.ranks[bars].label;told.textContent=wins+' won, '+(10-wins)+' lost. '+(end===start?'You are still '+end+'.':'From '+start+' to '+end+'.')};
cols.forEach(c=>c.querySelector('button').onclick=()=>{run++;const was=bars;bars=C.ranks.findIndex(r=>r.level===c.dataset.level);streak=0;show(bars,was);told.textContent='Starting from '+C.ranks[bars].label+'.'});
show(0);
const seen=new IntersectionObserver(async es=>{if(!es.some(e=>e.isIntersecting))return;seen.disconnect();const me=run;
for(const b of calm?C.intro.slice(-1):C.intro.slice(1)){if(me!==run)return;const was=bars;bars=b;show(b,was);await wait(620)}},{threshold:.55});seen.observe(stage)}`;
