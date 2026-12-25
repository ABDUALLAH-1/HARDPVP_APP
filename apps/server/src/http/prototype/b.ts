// PROTOTYPE, throwaway. Variant B: Download and Discord never leave the screen, next to a rank you can play with.
import { climb, discord, download, faq, footer, icon, join, levels, live, needs, plainWordmark, steps, tiered, type View } from './facts.ts';

export const css = `
.vb{display:grid;grid-template-columns:minmax(340px,30vw) minmax(0,1fr)}
.vb .side{position:sticky;top:0;height:100svh;overflow:auto;display:flex;flex-direction:column;gap:26px;padding:40px clamp(24px,2.6vw,44px) 84px;background:#fff;color:#000}
.vb .side .word{width:min(270px,80%);color:#004aad}
.vb .side h1{margin:0;font-size:clamp(28px,2.5vw,40px);line-height:1.08;font-weight:760;font-stretch:108%}
.vb .side p{margin:0;font-size:17px;line-height:1.5}
.vb .side .acts{display:grid;gap:10px}
.vb .side .go{justify-content:center;padding-inline:30px;background:#000;color:#fff}
.vb .side .go.dc{background:#004aad}
.vb .side .go:hover,.vb .side .go:focus-visible{background:#5de0e6;color:#000}
.vb .side nav{display:grid;margin-top:auto}
.vb .side nav a{padding:9px 0;color:#000;font-weight:620;text-decoration:none;border-top:1px solid #d4d4d4}
.vb .side nav a:hover{text-decoration:underline;text-underline-offset:5px}
.vb .sim{--f:#5a3706;--g:#96600d;position:relative;overflow:hidden;min-height:100svh;display:grid;align-content:space-between;gap:28px;padding:44px clamp(24px,4vw,72px) 84px;background:var(--f);transition:background-color .45s}
.vb .sim::before{content:"";position:absolute;inset:0;background:var(--g);opacity:.55;clip-path:polygon(44% 0,86% 0,46% 100%,4% 100%);transition:background-color .45s}
.vb .sim>*{position:relative}
.vb .sim h2,.vb .part h2{margin:0;font-size:clamp(28px,3vw,42px);line-height:1.06;font-weight:760;font-stretch:108%}
.vb .sim header p{margin:10px 0 0;max-width:40em;font-size:18px}
.vb .now{display:grid;grid-template-columns:auto minmax(0,1fr);gap:clamp(20px,4vw,64px);align-items:center}
.vb .now>img{width:clamp(180px,25vw,380px);height:auto}
.vb .name{font-size:clamp(42px,4.5vw,76px);line-height:1;font-weight:800;font-style:italic;font-stretch:118%;white-space:nowrap}
.vb .bars{display:flex;gap:5px;height:18px;margin:22px 0 12px;max-width:560px}
.vb .bars i{flex:1;background:rgb(255 255 255/.24);transform:skewX(-25.7deg)}
.vb .bars i.full{background:#fff}
.vb .left{font-size:18px}
.vb .told{min-height:1.6em;margin:18px 0 0;font-size:18px;font-weight:640}
.vb .ctl{display:flex;flex-wrap:wrap;align-items:center;gap:12px 14px;margin-top:20px}
.vb .ctl button{min-height:52px;padding:0 26px;border:0;font:700 17px Saira,sans-serif;cursor:pointer;background:#fff;color:#000}
.vb .ctl button+button{background:rgb(0 0 0/.45);color:#fff}
.vb .ctl button:active{translate:0 1px}
.vb .ctl label{display:flex;align-items:center;gap:10px;min-height:44px;font-size:16px;cursor:pointer}
.vb .ctl input{width:20px;height:20px;accent-color:#5de0e6}
.vb .line{display:grid;grid-template-columns:repeat(18,minmax(0,1fr)) minmax(0,1.6fr);align-items:end;gap:2px}
.vb .line button{padding:6px 0 10px;border:0;border-bottom:4px solid transparent;background:none;cursor:pointer}
.vb .line button:hover{background:rgb(255 255 255/.12)}
.vb .line button[aria-current=true]{border-color:#fff;background:rgb(255 255 255/.16)}
.vb .line img{display:block;width:100%;max-width:64px;height:auto;margin:auto}
.vb .part{padding:84px clamp(24px,4vw,72px)}
.vb .part+.part{border-top:1px solid rgb(255 255 255/.18)}
.vb .part>p{max-width:40em;font-size:18px;color:rgb(255 255 255/.8)}
.vb .film{display:grid;grid-auto-flow:column;grid-auto-columns:min(620px,82%);gap:22px;overflow-x:auto;scroll-snap-type:x mandatory;margin:32px calc(clamp(24px,4vw,72px)*-1) 0 0;padding-bottom:16px;scrollbar-color:#5de0e6 #1c1c1c}
.vb .film figure{margin:0;scroll-snap-align:start}
.vb .film img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
.vb .film b{display:block;margin-top:16px;font-size:22px;font-weight:720}
.vb .film figcaption{max-width:32em;color:rgb(255 255 255/.8)}
.vb .film figcaption b{color:#fff}
.vb .modes{width:100%;margin-top:28px;border-collapse:collapse;font-size:18px;text-align:left}
.vb .modes th,.vb .modes td{padding:15px 16px 15px 0;border-bottom:1px solid rgb(255 255 255/.18);font-weight:400;vertical-align:top}
.vb .modes thead th{font-weight:640;color:rgb(255 255 255/.7)}
.vb .modes tbody th{font-size:27px;font-weight:800;font-style:italic;font-stretch:115%}
.vb .rooms{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:40px clamp(28px,4vw,70px);margin-top:32px}
.vb .rooms dl{margin:0 0 28px}
.vb .rooms dt{font-size:20px;font-weight:720}
.vb .rooms dd{margin:3px 0 20px;color:rgb(255 255 255/.8)}
.vb .members{align-self:start;margin:0;padding:22px 24px;list-style:none;background:#1c1c1c}
.vb .members li{display:flex;align-items:center;gap:12px;padding:7px 0;font-weight:640}
.vb .members img{width:38px;height:38px}
.vb .members small{display:block;font-size:14px;font-weight:400;color:rgb(255 255 255/.72)}
.vb footer{padding:28px clamp(24px,4vw,72px) 90px}
@media(max-width:940px){
.vb{grid-template-columns:minmax(0,1fr)}
.vb .side{position:static;height:auto;padding:32px 20px}
.vb .side nav{display:none}
.vb .sim{min-height:0;padding:44px 20px}
.vb .line{grid-template-columns:repeat(6,minmax(0,1fr))}
.vb .rooms{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:560px){.vb .now{grid-template-columns:minmax(0,1fr);justify-items:start}.vb .now>div{width:100%}.vb .now>img{width:170px}.vb .part{padding-block:60px}.vb .modes{font-size:16px}}
`;

export const body = (view: View): string => `
<aside class="side">${plainWordmark}<h1>Ranked 1v1, 2v2 and 3v3 in ER:LC</h1>
<p>A free app for Windows. It finds your opponent, takes you both to the map, counts the rounds and keeps your rank.</p>
<div class="acts">${download(view)}${join(view)}</div><p>${live(view)}.</p>
<nav aria-label="On this page"><a href="#b-climb">How ranks work</a><a href="#b-match">What a match looks like</a><a href="#b-modes">Modes</a><a href="#b-discord">The Discord server</a><a href="#b-ask">Questions</a></nav></aside>
<main>
<section class="sim" id="b-climb"><header><h2>Try the climb</h2><p>One win fills a bar and one loss empties one. Press the buttons and see how far a good evening takes you. These are the real rules.</p></header>
<div class="now"><img data-icon src="${icon('gold', 1)}" alt=""><div><div class="name" data-name>Gold I</div><div class="bars" data-bars></div><div class="left" data-left></div>
<div class="ctl"><button type="button" data-win>Win a match</button><button type="button" data-lose>Lose a match</button><label><input type="checkbox" id="b-above" data-above>They are a whole level above me</label></div><p class="told" data-told role="status">Pick any rank below to start from it.</p></div></div>
<div class="line" aria-label="All ranks" role="group">${tiered.flatMap((l) => [1, 2, 3].map((t) => `<button type="button" data-rank="${l}-${t}"><img src="${icon(l, t)}" alt="${levels.find((x) => x.level === l)!.label} ${'I'.repeat(t)}"></button>`)).join('')}<button type="button" data-rank="hardinet-null"><img src="${icon('hardinet')}" alt="HARDINET"></button></div></section>
<section class="part" id="b-match"><h2>What a match looks like</h2><p>Best of 5, on one map. You never type a command or keep score.</p>
<div class="film" tabindex="0" role="group" aria-label="Pictures of a match">${steps.map((s) => `<figure><img src="prototype/${s.shot}.jpg" alt=""><figcaption><b>${s.title}</b>${s.text}</figcaption></figure>`).join('')}</div></section>
<section class="part" id="b-modes"><h2>Three modes, two ladders</h2>
<table class="modes"><thead><tr><th>Mode</th><th>You need</th><th>Ladder</th></tr></thead><tbody><tr><th>1v1</th><td>Just you</td><td>Its own</td></tr><tr><th>2v2</th><td>You, or a party of 2</td><td rowspan="2">One team ladder for both</td></tr><tr><th>3v3</th><td>You, or a party of up to 3</td></tr></tbody></table>
<p>Your first five ranked matches on a ladder decide where you start. Search for more than one mode at a time, or play unranked and keep your rank out of it.</p></section>
<section class="part" id="b-discord"><h2>Your rank follows you to Discord</h2>
<div class="rooms"><div><dl>${discord.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>${join(view)}</div>
<ul class="members" aria-label="How ranks look in the member list, an example">${[['hardinet', 'Zed_Prime', '#5de0e6', 'HARDINET'], ['diamond', 'NightOwl_77', '#c08bff', 'Diamond'], ['platinum', 'EliTheHat', '#79f0c6', 'Platinum'], ['gold', 'Kareem_X', '#ffc83d', 'Gold'], ['silver', 'DrumstickKing', '#cbd5de', 'Silver']].map(([l, n, c, r]) => `<li style="color:${c}"><img src="${icon(l as 'gold')}" alt=""><span>${n}<small>${r}</small></span></li>`).join('')}</ul></div></section>
<section class="part" id="b-ask"><h2>Questions</h2><p>You need ${needs.map((n) => n.replace(/^A/, 'a')).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>${faq(1)}</section>
${footer(view)}</main>`;

export const script = `
{const C=${JSON.stringify(climb)},FIELD=${JSON.stringify(Object.fromEntries(levels.map((l) => [l.level, [l.field, l.band]])))},root=document.querySelector('.vb'),$=n=>root.querySelector('[data-'+n+']');
let bars=C.start,streak=0;const top=C.ranks.length-1;
const show=told=>{const r=C.ranks[bars];$('icon').src='prototype/'+r.level+'-'+(r.tier||3)+'.svg';$('name').textContent=r.label;$('left').textContent=r.next||'You are one of the ten best players';
$('bars').innerHTML=Array.from({length:r.size},(_,i)=>'<i class="'+(i<r.filled?'full':'')+'"></i>').join('');root.querySelector('.sim').style.setProperty('--f',FIELD[r.level][0]);root.querySelector('.sim').style.setProperty('--g',FIELD[r.level][1]);
root.querySelectorAll('[data-rank]').forEach(b=>b.setAttribute('aria-current',b.dataset.rank===r.level+'-'+r.tier));if(told)$('told').textContent=told};
const play=won=>{const above=$('above').checked,before=C.ranks[bars],from=bars;let why;
if(won){streak++;const gain=1+(streak>=3)+above;bars=Math.min(top,bars+gain);why=gain===1?'One bar for the win.':gain+' bars: one for the win'+(streak>=3?', one for '+streak+' wins in a row':'')+(above?', one for beating a higher level':'')+'.'}
else{streak=0;const safe=above||bars<C.silver;if(!safe)bars--;why=safe?(above?'Losing to a higher level costs nothing.':'Nothing is lost in Bronze.'):'One bar lost.'}
const now=C.ranks[bars];show((now.label!==before.label?(bars>from?'Up to ':'Down to ')+now.label+'. ':'')+why)};
$('win').onclick=()=>play(true);$('lose').onclick=()=>play(false);
root.querySelectorAll('[data-rank]').forEach(b=>b.onclick=()=>{bars=C.ranks.findIndex(r=>r.level+'-'+r.tier===b.dataset.rank);streak=0;show('Starting from '+C.ranks[bars].label+'.')});show()}`;
