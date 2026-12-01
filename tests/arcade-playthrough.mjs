// Headless playthrough of Arcade Trio. The worlds are driven by the game's
// built-in test autopilot (?bot=N); this script answers the DOM screens with
// random choices and checks every measure logged its observations.
// Files are served from disk through Playwright request interception.
// Usage: node tests/arcade-playthrough.mjs [seed] [outFile]
import { createRequire } from 'module';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'arcade');
const base = 'http://arcade.test';
const seedArg = process.argv[2] || '1';
const outFile = process.argv[3];
let s = Number(seedArg) * 7 + 3;
const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
for (let k = 0; k < 10; k++) rnd();

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
await page.route(`${base}/**`, (route) => {
  const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root)) return route.fulfill({ status: 403 });
  try { route.fulfill({ status: 200, contentType: types[path.extname(file)] || 'application/octet-stream', body: readFileSync(file) }); }
  catch { route.fulfill({ status: 404 }); }
});
await page.goto(`${base}/index.html?test=1&bot=${seedArg}&scale=0.25&warp=4&PROLIFIC_PID=bot${seedArg}`);
await page.waitForFunction(() => window.__arcade);

const deadline = Date.now() + 420000;
let pausedOnce = false;
while (Date.now() < deadline) {
  if (await page.locator('.screen-box.end').count()) break;
  const open = await page.locator('#screen:not([hidden])').count();
  if (open) {
    const title = (await page.locator('#screen h2').first().textContent().catch(() => '')) || '';
    if (title === 'Paused') {
      // exercise the quit flow once, then keep playing
      if (!pausedOnce) { pausedOnce = true; await page.locator('#screen button[data-value="quit"]').click(); }
      else await page.locator('#screen button[data-value="resume"]').click();
      continue;
    }
    if (title.startsWith('Quit the game')) { await page.locator('#screen button[data-value="stay"]').click(); continue; }
    if (await page.locator('#share-range').count()) {
      await page.locator('#share-range').evaluate((r, v) => { r.value = String(Math.round(v * r.max)); r.dispatchEvent(new Event('input')); }, rnd());
      await page.locator('#share-confirm').click();
      continue;
    }
    if (await page.locator('#cheer-continue').count()) {
      const cheers = page.locator('[id^="cheer-"]:not(#cheer-continue):not([disabled])');
      const n = await cheers.count();
      if (n && rnd() < 0.5) { await cheers.nth(Math.floor(rnd() * n)).click(); await page.waitForTimeout(rnd() * 300); }
      else await page.locator('#cheer-continue').click();
      continue;
    }
    const btns = page.locator('#screen button:not([disabled])');
    const n = await btns.count();
    if (n) await btns.nth(Math.floor(rnd() * n)).click().catch(() => {});
    await page.waitForTimeout(30);
    continue;
  }
  // press P once during World 2 to exercise pause and quit-attempt logging
  if (!pausedOnce && await page.evaluate(() => window.__arcade.log.stage === 'world2' && window.__arcade.loop.t > 0)) {
    await page.waitForTimeout(1500);
    await page.keyboard.press('KeyP');
  }
  await page.waitForTimeout(100);
}

const data = await page.evaluate(() => window.__sessionData);
if (!data) {
  const tail = await page.evaluate(() => window.__arcade.log.events.slice(-12).map((e) => `${e.t} ${e.stage} ${e.type} ${JSON.stringify(e).slice(0, 140)}`));
  console.error('FAIL: game did not finish', errors, tail);
  await page.screenshot({ path: path.join(path.dirname(outFile || '/tmp/x'), `arcade-fail-${seedArg}.png`) }).catch(() => {});
  await browser.close();
  process.exit(1);
}
await browser.close();
const ind = data.indicators;
const counts = Object.fromEntries(Object.entries(ind.trials).map(([k, v]) => [k, v.length]));
// observations every player must produce
const expect = { O1: 4, O2: 3, O3: 6, C1: 3, C2: 5, C3: 3, E1: 3, E2: 3, E3: 3, A1: 3, A2: 5, A3: 3, N1: 3, N3: 3 };
const bad = Object.entries(expect).filter(([k, n]) => counts[k] !== n);
const nearMisses = data.events.filter((e) => e.type === 'near_miss').length;
console.log(JSON.stringify({ counts, nearMisses, quality: ind.quality, final: data.final, errors }, null, 1));
if (outFile) writeFileSync(outFile, JSON.stringify(data));
if (bad.length || errors.length || nearMisses !== 4) { console.error('FAIL', bad, errors, { nearMisses }); process.exit(1); }
console.log('PASS');
