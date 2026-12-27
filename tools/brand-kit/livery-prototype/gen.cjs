// PROTOTYPE: five staff car liveries for the BKM Munich 2020. node gen.cjs [1..5] writes out/<version>/<side>.png here. Needs Playwright.
const fs=require('fs'),{chromium}=require('playwright');
const R=__dirname+'/../../../',K=R+'tools/brand-kit/fonts/';
const src=fs.readFileSync(R+'packages/brand/src/index.ts','utf8');
const g=k=>src.match(new RegExp(k+": '([^']+)'"))[1];
const wm=src.slice(src.indexOf('wordmark:'));
const B={mark:g('points'),h:wm.match(/ h: '([^']+)'/)[1],p:wm.match(/ path: '([^']+)'/)[1]};
const font=(n,f)=>`@font-face{font-family:${n};src:url(data:font/ttf;base64,${fs.readFileSync(K+f).toString('base64')})}`;
const html=`<style>${font('Wide','saira-black-wide-italic.ttf')}${font('Nar','saira-black-narrow-italic.ttf')}</style><p style="font-family:Wide">a</p><p style="font-family:Nar">a</p><script>const B=${JSON.stringify(B)};${fs.readFileSync(__dirname+'/draw.js','utf8')}</script>`;
(async()=>{const b=await chromium.launch(),p=await b.newPage();p.on('pageerror',e=>console.log(e));
await p.setContent(html);await p.evaluate(()=>document.fonts.ready);
for(const n of (process.argv[2]||'12345'))for(const v of ['Left','Right','Front','Back','Top']){
 const d=await p.evaluate(([n,v])=>render(n,v),[+n,v]);fs.mkdirSync(`out/${n}`,{recursive:true});fs.writeFileSync(`out/${n}/${v}.png`,Buffer.from(d.split(',')[1],'base64'));}
await b.close()})();
