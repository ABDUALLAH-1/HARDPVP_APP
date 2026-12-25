// PROTOTYPE, throwaway. The chosen design: a poster, the state of the server, the ranks, then one match while you scroll.
import { discord, discordMark, download, faq, footer, icon, join, levels, needs, plainWordmark, steps, type View } from './facts.ts';
import { board, css as status } from './status.ts';

export const css = `${status}
.va{--edge:max(5vw,20px)}
.va .top{position:absolute;z-index:2;inset:0 0 auto;display:flex;align-items:center;gap:28px;padding:18px var(--edge)}
.va .top .word{width:118px}
.va .top nav{display:flex;gap:26px;margin-left:auto}
.va .top nav a{color:#fff;text-decoration:none;font-weight:600}
.va .top nav a:hover{text-decoration:underline;text-underline-offset:6px}
.va .hero{position:relative;overflow:hidden;min-height:min(820px,calc(100svh - 226px));display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);align-items:center;padding:96px var(--edge) 0;background:linear-gradient(165deg,#0b5bd0,#00429c 42%,#00173f)}
.va .hero::before{content:"";position:absolute;inset:-10% -20% -10% 46%;background:linear-gradient(200deg,#5de0e6,#0a5dbb 60%,#003a8c);clip-path:polygon(38% 0,78% 0,40% 100%,0 100%)}
.va .say{position:relative;z-index:2;display:grid;gap:26px;justify-items:start;padding-bottom:64px}
.va h1{margin:0;font-size:clamp(44px,6.1vw,100px);line-height:.94;font-weight:800;font-style:italic;font-stretch:120%;letter-spacing:-.01em}
.va .say p{margin:0;max-width:27em;font-size:clamp(18px,1.5vw,22px);line-height:1.45}
.va .acts{display:flex;flex-wrap:wrap;gap:12px 4px}
.va .hero .dc{background:#000}
.va .hero .dc:hover,.va .hero .dc:focus-visible{background:#fff;color:#000}
.va .squad{position:relative;align-self:end;height:min(62vh,600px)}
.va .squad img{position:absolute;bottom:-9%;filter:drop-shadow(0 18px 26px rgb(0 10 40/.5))}
.va .squad .p1{height:96%;left:50%;translate:-50% 0;z-index:1}
.va .squad .p2{height:72%;left:-1%}
.va .squad .p3{height:77%;right:-11%}
.va h2{margin:0;font-size:clamp(34px,4.4vw,60px);line-height:1.02;font-weight:780;font-stretch:112%}
.va .match{padding:120px var(--edge) 60px}
.va .match>p{max-width:36em;margin:16px 0 0;font-size:19px;color:rgb(255 255 255/.76)}
.va .play{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:clamp(28px,5vw,84px);margin-top:28px}
.va .screen{position:sticky;top:calc(50vh - min(26vw,300px));align-self:start;aspect-ratio:16/9;background:#000}
.va .screen img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .25s}
.va .screen img.on{opacity:1}
.va .steps{list-style:none;margin:0;padding:0}
.va .steps li{min-height:64vh;display:grid;align-content:center;gap:10px;opacity:.5;transition:opacity .25s}
.va .steps li.on{opacity:1}
.va .steps li img{display:none}
.va .steps h3{margin:0;font-size:clamp(25px,2.3vw,34px);line-height:1.12;font-weight:720}
.va .steps p{margin:0;font-size:18px;color:rgb(255 255 255/.8)}
.va .ranks{padding:100px 0 0}
.va .ranks header{padding:0 var(--edge);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px 64px;align-items:end}
.va .ranks header p{margin:0;font-size:18px;color:rgb(255 255 255/.8);max-width:36em}
.va .cols{--h:440px;margin-top:44px;overflow:hidden}
.va .cols ol{list-style:none;display:grid;grid-template-columns:1.3fr repeat(5,1fr) 1.8fr;height:var(--h);margin:0 calc(var(--h)*-.12);padding:0;transform:skewX(-14deg)}
.va .cols li{background:var(--f);display:grid}
.va .cols li>div{transform:skewX(14deg);display:grid;justify-items:center;align-content:end;gap:4px;padding-bottom:36px;text-align:center}
.va .cols img{width:min(150px,96%);height:auto;margin-bottom:22px}
.va .cols li:last-child img{width:270px}.va .cols li:first-child>div{padding-left:44px}.va .cols li:last-child>div{padding-right:52px}
.va .cols b{font-size:21px;font-weight:720}
.va .cols span{font-size:15px;color:rgb(255 255 255/.86)}
.va .club{position:relative;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:40px clamp(32px,6vw,110px);align-items:center;padding:110px var(--edge);background:#5de0e6;color:#000}
.va .club>.dmark{position:absolute;width:min(720px,70vw);left:-9vw;bottom:-150px;color:#fff;opacity:.34}
.va .club>div,.va .club dl{position:relative}
.va .club>div{display:grid;gap:24px;justify-items:start}
.va .club>div p{margin:0;font-size:20px;line-height:1.45;max-width:26em}
.va .club .dc{background:#000;font-size:21px}
.va .club .dc:hover,.va .club .dc:focus-visible{background:#fff;color:#000}
.va .club dl{margin:0;display:grid;grid-template-columns:1fr 1fr;gap:34px 40px}
.va .club dt{font-size:21px;line-height:1.2;font-weight:740}
.va .club dd{margin:6px 0 0;font-size:17px;line-height:1.45}
.va .ask{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:48px clamp(32px,6vw,110px);padding:110px var(--edge)}
.va .ask ul{margin:24px 0 32px;padding:0;list-style:none;font-size:19px}
.va .ask li{padding:10px 0;border-bottom:1px solid rgb(255 255 255/.18)}
.va footer{padding:28px var(--edge) 40px}
@media(max-width:900px){
.va .top nav a:not(.keep){display:none}
.va .hero{grid-template-columns:1fr;padding-top:104px;min-height:0;gap:8px}
.va .hero::before{inset:52% -40% -10% 10%}
.va .say{padding-bottom:0}
.va .squad{height:340px;max-width:400px;width:88%;margin:0 auto}
.va .play{grid-template-columns:1fr}.va .screen{display:none}
.va .steps li{min-height:0;opacity:1;padding:26px 0}
.va .steps li img{display:block;width:100%;margin-bottom:10px}
.va .match{padding-top:72px}
.va .ranks header,.va .club,.va .ask{grid-template-columns:1fr}
.va .cols{overflow:visible}
.va .cols ol{display:block;height:auto;transform:none;margin:0}
.va .cols li:nth-child(n)>div{transform:none;grid-template-columns:72px 1fr;justify-items:start;text-align:left;align-content:center;column-gap:18px;row-gap:0;padding:12px var(--edge)}
.va .cols img,.va .cols li:last-child img{width:72px;margin:0;grid-row:span 2}
.va .club,.va .ask{padding-top:72px;padding-bottom:72px}
}
@media(max-width:560px){.va .club dl{grid-template-columns:1fr}}
`;

export const body = (view: View): string => `
<header class="top">${plainWordmark}<nav aria-label="On this page"><a href="#a-ranks">Ranks</a><a href="#a-match">How a match goes</a><a href="#a-ask">Questions</a><a class="keep" href="#a-discord">Discord</a></nav></header>
<section class="hero"><div class="say"><h1>Ranked fights in ER:LC</h1>
<p>HARDPVP finds you an opponent, takes you both to the map, counts the rounds and keeps your rank. It is a free app that opens over Roblox.</p>
<div class="acts">${download(view)}${join(view)}</div></div>
<div class="squad" aria-hidden="true"><img class="p2" src="prototype/two.webp" alt=""><img class="p3" src="prototype/three.webp" alt=""><img class="p1" src="prototype/one.webp" alt=""></div></section>
<section aria-label="The server right now">${view.statuses.map(({ name, status }, i) => `<div data-status="${name}"${i ? ' hidden' : ''}>${board(status, view)}</div>`).join('')}</section>
<main>
<section class="ranks" id="a-ranks"><header><h2>Seven levels to climb</h2><p>Win ranked matches and you climb. 1v1 has its own ladder, and 2v2 and 3v3 share one. Each level has three tiers. From your third win in a row, every win fills two bars. In Bronze you lose nothing.</p></header>
<div class="cols"><ol>${levels.map((l) => `<li style="--f:${l.field}"><div><img src="${icon(l.level)}" alt=""><b>${l.label}</b><span>${l.wins ? `${l.wins} wins a tier` : 'Only the ten best players hold it'}</span></div></li>`).join('')}</ol></div></section>
<section class="match" id="a-match"><h2>One match, start to finish</h2><p>You never type a command or keep score. This is what you see on screen.</p>
<div class="play"><div class="screen" aria-hidden="true">${steps.map((s, i) => `<img src="prototype/${s.shot}.jpg" alt=""${i ? '' : ' class="on"'}>`).join('')}</div>
<ol class="steps">${steps.map((s, i) => `<li${i ? '' : ' class="on"'}><img src="prototype/${s.shot}.jpg" alt="" loading="lazy"><h3>${s.title}</h3><p>${s.text}</p></li>`).join('')}</ol></div></section>
<section class="club" id="a-discord">${discordMark}<div><h2>Meet your next opponent on Discord</h2><p>Find teammates, show your rank and talk to the staff. The app signs you in with the same account.</p>${join(view)}</div>
<dl>${discord.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl></section>
<section class="ask" id="a-ask"><div><h2>Before you start</h2><ul>${needs.map((n) => `<li>${n}</li>`).join('')}</ul>${download(view)}</div><div>${faq()}</div></section>
</main>${footer(view)}`;

export const script = `
{const root=document.querySelector('.va'),shots=[...root.querySelectorAll('.screen img')],items=[...root.querySelectorAll('.steps li')];
const watch=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){const n=items.indexOf(e.target);items.forEach((x,i)=>x.classList.toggle('on',i===n));shots.forEach((x,i)=>x.classList.toggle('on',i===n))}},{rootMargin:'-49% 0px -49% 0px'});
items.forEach(x=>watch.observe(x))}`;
