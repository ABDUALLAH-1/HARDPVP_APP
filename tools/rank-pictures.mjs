// Draws the Ranks as PNG files for Discord, which does not show SVG. Run it again after a change to packages/brand/src/ranks.ts:
//   node tools/rank-pictures.mjs
// It needs Playwright with a Chromium. The app asks for these files by name (overlay/activity.ts).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { UNPLACED_SVG, rankSvg } from '../packages/brand/src/ranks.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const folder = fileURLToPath(new URL('../apps/server/src/http/website/assets/', import.meta.url));
const pictures = [['none', UNPLACED_SVG], ['hardinet', rankSvg('hardinet', 3)]];
for (const level of ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master']) {
  for (const tier of [1, 2, 3]) pictures.push([`${level}-${tier}`, rankSvg(level, tier)]);
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
for (const [name, svg] of pictures) {
  await page.setContent(`<style>*{margin:0}body{background:#0b0e13;display:grid;place-items:center;height:512px}svg{width:440px;height:440px}</style>${svg}`);
  await page.screenshot({ path: `${folder}rank-${name}.png` });
}
await browser.close();
