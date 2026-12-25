// PROTOTYPE, throwaway. The design chosen for the website, on the existing `/` route with `?variant=A`.
// Question: is this the page, with the ranks before the match, a better server status and only the questions people ask?
// Only reachable with DEV_LOGIN, which production refuses. The two designs that lost are in commit 4ed9060.
import { readFile } from 'node:fs/promises';
import { LEVELS } from '@hardpvp/shared';
import { rankSvg } from '../../../../desktop/src/ui/rank-art.ts';
import { body, css, script } from './a.ts';
import type { View } from './facts.ts';

const base = `
*{box-sizing:border-box}html{scroll-behavior:smooth;background:#000}
body{margin:0;background:#000;color:#fff;font:400 17px/1.55 Saira,system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip;color-scheme:dark}
a{color:#5de0e6}a:focus-visible,button:focus-visible,summary:focus-visible,input:focus-visible{outline:3px solid #5de0e6;outline-offset:3px}
[hidden]{display:none!important}
h1,h2,h3{text-wrap:balance}b{font-variant-numeric:tabular-nums}.word{display:block;height:auto}
.go{display:inline-flex;align-items:center;gap:12px;padding:16px clamp(34px,4vw,50px);white-space:nowrap;color:#000;background:#fff;font-weight:750;font-stretch:112%;font-size:18px;line-height:1.5;text-decoration:none;clip-path:polygon(27px 0,100% 0,calc(100% - 27px) 100%,0 100%)}
.go:hover,.go:focus-visible{background:#5de0e6;color:#000;outline:0}
.dc{background:#004aad;color:#fff}.go .dmark{width:25px;flex:none}
details{border-bottom:1px solid rgb(255 255 255/.18)}
summary{padding:17px 0;font-size:19px;font-weight:660;cursor:pointer}summary::marker{color:#5de0e6}
details p{margin:0;padding:0 0 20px;max-width:62ch;color:rgb(255 255 255/.82)}
footer{color:rgb(255 255 255/.7);font-size:15px;border-top:1px solid rgb(255 255 255/.18)}footer nav{display:flex;gap:24px}footer p{margin:10px 0 0}
#switch{position:fixed;z-index:99;left:50%;bottom:14px;translate:-50% 0;display:flex;align-items:center;border-radius:99px;background:#ffe600;color:#000;font:600 14px system-ui,sans-serif;box-shadow:0 0 0 2px #000,0 6px 24px rgb(0 0 0/.5)}
#switch.off{visibility:hidden}
#switch button{width:44px;height:44px;border:0;border-radius:99px;background:none;color:#000;font-size:20px;cursor:pointer}
#switch span{min-width:170px;text-align:center}
@media(prefers-reduced-motion:reduce){*{transition:none!important}html{scroll-behavior:auto}}`;

const switcher = `
{const states=[...document.querySelectorAll('[data-status]')],bar=document.querySelector('#switch'),label=bar.querySelector('span');let at=0,timer;
const go=n=>{at=(n+states.length)%states.length;states.forEach((s,i)=>s.hidden=i!==at);label.textContent='Example: '+states[at].dataset.status};
const [back,next]=bar.querySelectorAll('button');back.onclick=()=>go(at-1);next.onclick=()=>go(at+1);bar.hidden=states.length<2;
addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='ArrowLeft')go(at-1);if(e.key==='ArrowRight')go(at+1)});
document.querySelectorAll('[data-nolink]').forEach(l=>l.onclick=e=>{e.preventDefault();bar.hidden=false;bar.classList.remove('off');label.textContent='No invite link yet';clearTimeout(timer);timer=setTimeout(()=>go(at),1800)});new IntersectionObserver(([e])=>bar.classList.toggle('off',!e.isIntersecting)).observe(document.querySelector('.st').closest('section'));go(0)}`;

export const prototypePage = (view: View): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HARDPVP website prototype</title>
<meta name="claude:search" content="Prototype of a game community website: a blue poster, a live server status with one seat for every place, seven rank levels, one match step by step, Discord and common questions.">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Saira:ital,wdth,wght@0,75..125,400..800;1,75..125,400..800&display=swap">
<style>${base}${css}</style></head><body>
<div class="va">${body(view)}</div>
<div id="switch" role="group" aria-label="Example server states"><button type="button" aria-label="Previous example">‹</button><span role="status"></span><button type="button" aria-label="Next example">›</button></div>
<script>${script}${switcher}</script></body></html>`;

const shots = new URL('./shots/', import.meta.url);
const people = new URL('./avatars/', import.meta.url);
const icons = new Map<string, string>(LEVELS.flatMap((level) => ([1, 2, 3] as const).map((tier) => [`${level}-${tier}.svg`, rankSvg(level, tier)] as const)));
const files = new Map<string, URL>([
  ...['menu', 'vote', 'countdown', 'round', 'result', 'new-level'].map((n) => [`${n}.jpg`, new URL(`${n}.jpg`, shots)] as const),
  ...['one', 'two', 'three'].map((n) => [`${n}.webp`, new URL(`${n}.webp`, people)] as const),
]);
export const prototypeNames = [...icons.keys(), ...files.keys()];

export async function prototypeFile(name: string): Promise<{ type: string; body: string | Buffer } | null> {
  const icon = icons.get(name);
  if (icon) return { type: 'image/svg+xml', body: icon };
  const file = files.get(name);
  return file ? { type: name.endsWith('.jpg') ? 'image/jpeg' : 'image/webp', body: await readFile(file) } : null;
}
