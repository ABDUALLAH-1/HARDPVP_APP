// Turns ranks/*.svg into 1024 px transparent PNGs in out/ranks-1024 for rank_tiles.py.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const dir = path.join(__dirname, 'ranks'), out = 'out/ranks-1024';
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.svg'))) {
    await page.setContent(`<style>body{margin:0}svg{width:1024px;height:1024px;display:block}</style>${fs.readFileSync(path.join(dir, f), 'utf8')}`);
    await page.screenshot({ path: path.join(out, f.replace('.svg', '.png')), omitBackground: true });
  }
  await browser.close();
})();
