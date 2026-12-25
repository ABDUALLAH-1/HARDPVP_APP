// PROTOTYPE, throwaway. Variant C: the website is the F1 menu of the app. One screen, tabs, no page to scroll.
import { discord, discordMark, download, faq, footer, icon, join, levels, live, mark, steps, type View } from './facts.ts';

const tabs = [
  ['play', 'Play'],
  ['match', 'A match'],
  ['ranks', 'Ranks'],
  ['discord', 'Discord'],
  ['ask', 'Questions'],
] as const;

export const css = `
.vc .hud,.vc .slots,.vc .pick,.vc .tabs{--lean:calc(var(--h)*.482)}
.vc{position:relative;min-height:100svh;display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;justify-items:center;gap:14px;padding:14px 20px 78px;overflow:hidden;background:linear-gradient(#33414e,#59645f 57.8%,#1a2219 58%,#0f150f)}
.vc::before{content:"";position:absolute;inset:0;background:rgb(0 0 0/.42)}
.vc>*{position:relative}
.vc .hud{--h:46px;display:flex;align-items:center;gap:22px;min-height:var(--h);padding:0 44px;background:#000;clip-path:polygon(var(--lean) 0,100% 0,calc(100% - var(--lean)) 100%,0 100%)}
.vc .hud .mark{width:32px;color:#5de0e6}
.vc .stage{width:min(1240px,100%);align-self:center}
.vc .pane[hidden]{display:none}
.vc .slots{--h:min(50vh,500px,44vw);display:grid;grid-template-columns:repeat(3,minmax(0,1fr));height:var(--h);padding:0 calc(var(--lean)/2)}
.vc .slot{position:relative;margin:0 calc(var(--lean)/-2 + 5px)}
.vc .slot::before{content:"";position:absolute;inset:0;background:linear-gradient(#020817e6,#0a1f4de6);clip-path:polygon(var(--lean) 0,100% 0,calc(100% - var(--lean)) 100%,0 100%)}
.vc .slot.on::before{background:linear-gradient(195deg,#5de0e6,#0a5dbb 45%,#00429c)}
.vc .slot>img{position:absolute;left:50%;bottom:17%;height:92%;translate:-50% 0;opacity:.24;transition:opacity .2s;filter:drop-shadow(0 10px 18px rgb(0 0 0/.4))}
.vc .slot.on>img{opacity:1}
.vc .slot div{position:absolute;left:calc(var(--lean)*.3);right:calc(var(--lean)*.75);bottom:18px;display:flex;align-items:center;justify-content:center;gap:12px;font-size:18px;font-weight:680;opacity:.55}
.vc .slot.on{z-index:1}.vc .slot.on div{opacity:1}
.vc .slot div img{width:52px}
.vc .bar{width:min(1240px,100%);display:grid;grid-template-columns:auto auto minmax(0,1fr) auto auto;align-items:center;gap:14px 20px;padding:14px 22px;background:#000}
.vc .pick{--h:40px;display:flex}
.vc .pick button{height:var(--h);padding:0 26px;margin-right:-14px;border:0;background:#1c1c1c;color:#fff;font:700 16px Saira,sans-serif;cursor:pointer;clip-path:polygon(var(--lean) 0,100% 0,calc(100% - var(--lean)) 100%,0 100%)}
.vc .pick button[aria-pressed=true]{background:#fff;color:#000}
.vc .pick.mode button{font-style:italic;font-weight:800}
.vc .pick.mode button[aria-pressed=true]{background:#5de0e6}
.vc .pick button:focus-visible,.vc .tabs button:focus-visible{outline:0;text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px}
.vc .bar p{margin:0;font-size:16px;line-height:1.4;color:rgb(255 255 255/.86)}
.vc .bar .go{font-size:17px;padding-block:14px}
.vc .tabs{--h:54px;display:flex;max-width:100%}
.vc .tabs button{height:var(--h);min-width:136px;padding:0 30px;margin-right:-18px;border:0;background:#000;color:#fff;font:650 16px Saira,sans-serif;cursor:pointer;clip-path:polygon(var(--lean) 0,100% 0,calc(100% - var(--lean)) 100%,0 100%)}
.vc .tabs button:hover{background:#1c1c1c}
.vc .tabs button[aria-current=true]{background:#fff;color:#000}
.vc h1,.vc h2{margin:0;font-size:clamp(28px,3vw,42px);line-height:1.08;font-weight:760;font-stretch:108%}
.vc h1{margin-bottom:58px;text-align:center}
.vc .panel{background:#000;padding:clamp(22px,3vw,44px);max-height:66vh;overflow:auto}
.vc .show{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:0 clamp(22px,3vw,44px);padding:0;overflow:hidden}
.vc .show>img{display:block;width:100%;height:100%;aspect-ratio:16/9;object-fit:cover}
.vc .show>div{display:grid;align-content:space-between;gap:24px;padding:clamp(20px,2.6vw,38px) clamp(20px,2.6vw,38px) clamp(20px,2.6vw,38px) 0}
.vc .show p{font-size:18px;color:rgb(255 255 255/.86)}
.vc .pips{display:flex;gap:4px;margin-bottom:22px}
.vc .pips i{flex:1;height:8px;background:rgb(255 255 255/.22);transform:skewX(-25.7deg)}.vc .pips i.on{background:#5de0e6}
.vc .rows{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:0;margin:26px 0 24px}
.vc .rows button{display:grid;justify-items:center;gap:10px;padding:20px 4px 16px;border:0;background:var(--f);color:#fff;font:680 17px Saira,sans-serif;cursor:pointer}
.vc .rows button img{width:min(112px,92%)}
.vc .rows button[aria-pressed=true]{box-shadow:inset 0 -6px #fff}
.vc .panel>p{margin:0;font-size:18px;max-width:46em}
.vc .guild{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);padding:0;overflow:hidden}
.vc .guild>div{display:grid;align-content:center;justify-items:start;gap:22px;padding:clamp(24px,3.4vw,54px);background:#5de0e6;color:#000}
.vc .guild>div>.dmark{width:84px}
.vc .guild>div p{margin:0;font-size:19px;line-height:1.45}
.vc .guild>div .go{background:#000;color:#fff}
.vc .guild dl{margin:0;padding:clamp(24px,3.4vw,54px);align-self:center}
.vc .guild dt{font-size:20px;font-weight:720}.vc .guild dd{margin:3px 0 20px;color:rgb(255 255 255/.8)}
.vc footer{padding:24px 0 0;border:0}
@media(max-width:940px){
.vc .slot div img{display:none}
.vc .bar{grid-template-columns:auto auto;justify-content:start}.vc .bar p{grid-column:1/-1;order:3}.vc .bar .go{order:4;justify-self:start}
.vc .show,.vc .guild{grid-template-columns:minmax(0,1fr)}.vc .show>div{padding:0 22px 22px}.vc .show,.vc .guild{overflow:auto}
}
@media(max-width:640px){
.vc{padding:10px 10px 74px;gap:10px;overflow:clip visible}
.vc .hud{padding:0 30px;gap:12px;font-size:14px}
.vc .slots{--h:270px;padding:0 20px}.vc .slot{margin-inline:-46px}.vc .slot>img{height:78%;bottom:24%}
.vc h1{font-size:26px;margin-bottom:34px}
.vc .slot div{font-size:14px;bottom:12px}.vc .slot div img{display:none}
.vc .bar{grid-template-columns:minmax(0,1fr);padding:14px}.vc .bar .go{justify-self:stretch;justify-content:center}
.vc .tabs{--h:46px;width:100%}.vc .tabs button{flex:1 1 auto;min-width:0;padding:0 9px;margin-right:-8px;font-size:13px;clip-path:none}.vc .tabs button:last-child{margin-right:0}
.vc .rows{grid-template-columns:repeat(4,minmax(0,1fr))}.vc .rows button{font-size:14px}
.vc .panel{max-height:none}.vc:not([data-on=play]) .bar :is(.pick,p){display:none}
.vc .stage{align-self:start}
}
`;

export const body = (view: View): string => `
<div class="hud">${mark}<span>${live(view)}</span></div>
<main class="stage">
<section class="pane" data-pane="play"><h1>Ranked fights in ER:LC</h1><div class="slots" aria-hidden="true">
<div class="slot"><img src="prototype/two.webp" alt=""><div><img src="${icon('platinum', 1)}" alt=""><span>Teammate</span></div></div>
<div class="slot on"><img src="prototype/one.webp" alt=""><div><img src="${icon('silver', 2)}" alt=""><span>You</span></div></div>
<div class="slot"><img src="prototype/three.webp" alt=""><div><img src="${icon('gold', 1)}" alt=""><span>Teammate</span></div></div></div></section>
<section class="pane" data-pane="match" hidden><div class="panel show"><img data-shot src="prototype/menu.jpg" alt=""><div><div aria-live="polite"><div class="pips" aria-hidden="true">${steps.map(() => '<i></i>').join('')}</div><h2 data-title></h2><p data-text></p></div><div class="pick"><button type="button" data-back>Back</button><button type="button" data-next aria-pressed="true">Next</button></div></div></div></section>
<section class="pane" data-pane="ranks" hidden><div class="panel"><h2>Seven levels to climb</h2><div class="rows">${levels.map((l) => `<button type="button" style="--f:${l.field}" data-level="${l.level}"><img src="${icon(l.level)}" alt="">${l.label}</button>`).join('')}</div><p data-about aria-live="polite"></p></div></section>
<section class="pane" data-pane="discord" hidden><div class="panel guild"><div>${discordMark}<h2>The HARDPVP Discord server</h2><p>Find teammates, show your rank and talk to the staff.</p>${join(view)}</div><dl>${discord.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl></div></section>
<section class="pane" data-pane="ask" hidden><div class="panel"><h2>Questions</h2>${faq(1)}${footer(view)}</div></section>
</main>
<div class="bar"><div class="pick" role="group" aria-label="Kind of match"><button type="button" data-kind="ranked" aria-pressed="true">Ranked</button><button type="button" data-kind="fun" aria-pressed="false">Unranked</button></div>
<div class="pick mode" role="group" aria-label="Mode">${['1v1', '2v2', '3v3'].map((m, i) => `<button type="button" data-mode="${m}" aria-pressed="${!i}">${m}</button>`).join('')}</div><p data-hint aria-live="polite"></p>${join(view, 'Join Discord')}${download(view, 'Download the app')}</div>
<nav class="tabs" aria-label="Pages">${tabs.map(([k, t], i) => `<button type="button" data-tab="${k}" aria-current="${!i}">${t}</button>`).join('')}</nav>`;

export const script = `
{const STEPS=${JSON.stringify(steps)},ABOUT=${JSON.stringify(Object.fromEntries(levels.map((l) => [l.level, l.level === 'hardinet' ? 'HARDINET is held by the ten best players on each ladder who have climbed past Master III. Someone better can take your place.' : `${l.label} takes ${l.wins} wins for each of its three tiers. ${l.level === 'bronze' ? 'Nothing is lost here, so a bad day costs you nothing.' : 'From your third win in a row, every win fills two bars.'}`])))};
const root=document.querySelector('.vc'),all=s=>[...root.querySelectorAll(s)],one=s=>root.querySelector(s);
const press=(set,on)=>set.forEach(b=>b.setAttribute('aria-pressed',b===on));
let kind='ranked',mode='1v1',at=0;
const TEXT={'1v1':'One against one, on a ladder of its own.','2v2':'Bring a friend, or let the app find you a teammate.','3v3':'A party of up to three. Missing players are filled in.'};
const lobby=()=>{const n=+mode[0];all('.slot').forEach((s,i)=>s.classList.toggle('on',i===1||(i===0&&n>1)||(i===2&&n>2)));one('[data-hint]').textContent=TEXT[mode]+(kind==='ranked'?' Your rank moves.':' Your rank stays as it is.')};
all('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;press(all('[data-mode]'),b);lobby();tab('play')});
all('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;press(all('[data-kind]'),b);lobby();tab('play')});
const tab=k=>{root.dataset.on=k;all('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==k);all('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===k))};
all('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
const step=n=>{at=(n+STEPS.length)%STEPS.length;const s=STEPS[at];one('[data-shot]').src='prototype/'+s.shot+'.jpg';one('[data-title]').textContent=s.title;one('[data-text]').textContent=s.text;all('.pips i').forEach((p,i)=>p.classList.toggle('on',i<=at))};
one('[data-back]').onclick=()=>step(at-1);one('[data-next]').onclick=()=>step(at+1);
const level=b=>{press(all('[data-level]'),b);one('[data-about]').textContent=ABOUT[b.dataset.level]};all('[data-level]').forEach(b=>b.onclick=()=>level(b));
tab('play');lobby();step(0);level(all('[data-level]')[2])}`;
