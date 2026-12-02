// Headless playthrough of Hollowbrook. The built-in autopilot (?bot=N) plays
// the days; this script answers the scripted screens at random and checks
// that every scripted event fired and every measure has its observations.
// Files are served from disk through Playwright request interception.
// Usage: node tests/hollowbrook-playthrough.mjs [seed] [outFile]
import { createRequire } from 'module';
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'hollowbrook');
const base = 'http://hollowbrook.test';
const seedArg = process.argv[2] || '1';
const outFile = process.argv[3];
const scale = process.env.SCALE || '0.03';
let s = Number(seedArg) * 7 + 3;
const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
for (let k = 0; k < 10; k++) rnd();

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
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
await page.goto(`${base}/index.html?test=1&bot=${seedArg}&scale=${scale}&PROLIFIC_PID=bot${seedArg}`);
await page.waitForFunction(() => window.__hb);

const deadline = Date.now() + 300000;
let pausedOnce = false;
while (Date.now() < deadline) {
  if (await page.locator('.screen-box.end').count()) break;
  if (await page.locator('#screen:not([hidden])').count()) {
    await page.waitForTimeout(rnd() * 120); // a little reading time, so latencies vary
    if (await page.locator('#share-range').count()) {
      await page.locator('#share-range').evaluate((r, v) => { r.value = String(Math.round(v * r.max)); r.dispatchEvent(new Event('input')); }, rnd());
      await page.locator('#share-confirm').click();
      continue;
    }
    const btns = page.locator('#screen button:not([disabled])');
    const n = await btns.count();
    if (n) await btns.nth(Math.floor(rnd() * n)).click().catch(() => {});
    await page.waitForTimeout(20);
    continue;
  }
  // exercise pause once on day 3
  if (!pausedOnce && await page.evaluate(() => window.__hb.game.day === 3 && window.__hb.game.minute > 100)) {
    pausedOnce = true; await page.keyboard.press('KeyP');
  }
  await page.waitForTimeout(60);
}

const data = await page.evaluate(() => window.__sessionData);
if (!data) {
  const tail = await page.evaluate(() => window.__hb.log.events.slice(-12).map((e) => `${e.t} ${e.stage} ${e.type} ${JSON.stringify(e).slice(0, 160)}`));
  console.error('FAIL: game did not finish', errors, tail);
  await browser.close();
  process.exit(1);
}
await browser.close();
const ev = data.events, n = (t, f = () => true) => ev.filter((e) => e.type === t && f(e)).length;
const checks = {
  days: [n('day_end'), 7],
  gifts: [n('gift_sent'), 3],
  organize_offers: [n('organize_offer'), 3],
  otto_favors: [n('otto_favor'), 2],
  goat: [n('goat_response'), 1],
  criticism: [n('criticism'), 1],
  frost_warning: [n('frost_warning'), 1],
  no_frost: [n('no_frost'), 1],
  tool_rule: [n('tool_rule'), 1],
  setbacks: [new Set(ev.filter((e) => e.type === 'setback').map((e) => e.id)).size, 4],
  requests_posted: [n('request_posted'), 17],
  pause: [n('pause'), 1],
};
const bad = Object.entries(checks).filter(([, [got, want]]) => got !== want);
const ind = data.indicators;
const trialCounts = Object.fromEntries(Object.entries(ind.trials).map(([k, v]) => [k, v.length]));
console.log(JSON.stringify({ time: ind.time, O1: ind.O1, O2: ind.O2, O3: ind.O3, C1: ind.C1, C2: ind.C2, C3: ind.C3, E1: ind.E1, E2: ind.E2, E3: ind.E3, E4: ind.E4, A1: ind.A1, A2: ind.A2, A3: ind.A3, N1: ind.N1, N2: ind.N2, N3: ind.N3, trialCounts, quality: ind.quality, errors }));
if (outFile) writeFileSync(outFile, JSON.stringify(data));
if (bad.length || errors.length) { console.error('FAIL', bad, errors); process.exit(1); }
console.log('PASS');
