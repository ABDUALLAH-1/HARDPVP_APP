// Writes each divider as a GIF and a still PNG to out/divider. Needs Playwright and gifski (set GIFSKI if it is not on your path).
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process'), { chromium } = require('playwright');
(async () => {
  const server = http.createServer((q, r) => {
    if (q.url === '/') return r.setHeader('content-type', 'text/html').end('<script src="lines.js"></script>');
    const f = path.join(__dirname, path.basename(q.url));
    if (!fs.existsSync(f)) return r.writeHead(404).end();
    r.setHeader('content-type', { '.svg': 'image/svg+xml', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(f)]);
    r.end(fs.readFileSync(f));
  }).listen(0);
  const browser = await chromium.launch(), page = await browser.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.goto(`http://localhost:${server.address().port}/`);
  fs.mkdirSync('out/divider', { recursive: true });
  for (const [name, count, still] of await page.evaluate(() => Object.entries(LINES).map(([n, l]) => [n, l[1], l[2]]))) {
    const get = async (t, gif, file) => fs.writeFileSync(file, Buffer.from(await page.evaluate(([n, t, g]) => shot(n, t, g), [name, t, gif]), 'base64'));
    await get(still, false, `out/divider/divider-${name}-still.png`);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'divider-')), files = [];
    for (let i = 0; i < count; i++) { files.push(path.join(dir, String(i).padStart(3, '0') + '.png')); await get(i / count, true, files[i]); }
    execFileSync(process.env.GIFSKI || 'gifski', ['--fps', '25', '--width', '1200', '--height', '80', '--quality', '95', '-o', `out/divider/divider-${name}-animated.gif`, ...files], { stdio: 'pipe' });
    fs.rmSync(dir, { recursive: true });
  }
  await browser.close(); server.close();
})();
