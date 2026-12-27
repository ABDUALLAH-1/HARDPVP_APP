// Screenshots every picture in all.html to png/. Run bot.py first. Needs Playwright.
const {chromium}=require('playwright'),fs=require('fs');(async()=>{const b=await chromium.launch();fs.mkdirSync('png',{recursive:true});const ids=JSON.parse(fs.readFileSync('ids.json'));
await Promise.all([0,1,2].map(async k=>{const p=await b.newPage({viewport:{width:2400,height:1400}});await p.goto('file://'+process.cwd()+'/all.html');for(const id of ids.filter((_,i)=>i%3==k))await p.locator('#'+id).screenshot({path:`png/${id}.png`,omitBackground:true})}));await b.close()})()
