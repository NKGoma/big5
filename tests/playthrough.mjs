// Headless bot playthrough: plays the whole game with random choices at a
// compressed time scale and checks that every element produced its trials.
// Files are served from disk through Playwright request interception
// (no local server needed).
// Usage: node tests/playthrough.mjs [seed] [outFile]
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = 'http://fogvalley.test';
const seedArg = process.argv[2] || '1';
const outFile = process.argv[3];
let s = Number(seedArg);
const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
for (let k = 0; k < 10; k++) rnd(); // small seeds start near 0

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
await page.route(`${base}/**`, (route) => {
  const rel = new URL(route.request().url()).pathname.replace(/^\/+/, '') || 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root)) return route.fulfill({ status: 403 });
  try { route.fulfill({ status: 200, contentType: types[path.extname(file)] || 'application/octet-stream', body: readFileSync(file) }); }
  catch { route.fulfill({ status: 404 }); }
});
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${base}/index.html?test=1&scale=0.05&PROLIFIC_PID=bot${seedArg}`);
await page.waitForFunction(() => window.__fog);
const { HOUSES } = await page.evaluate(async () => ({ HOUSES: (await import('/js/map.js')).HOUSES }));

const clickHouse = async (id) => {
  const h = HOUSES.find((x) => x.id === id);
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box.x + ((h.x + 0.5) / 20) * box.width, box.y + ((h.y + 0.5) / 12) * box.height);
};
const clickFog = async () => {
  const box = await page.locator('#map').boundingBox();
  const [tx, ty] = [[0, 0], [10, 0], [19, 0], [19, 11], [1, 11], [15, 0], [11, 11]][Math.floor(rnd() * 7)];
  await page.mouse.click(box.x + ((tx + 0.5) / 20) * box.width, box.y + ((ty + 0.5) / 12) * box.height);
};

const deadline = Date.now() + 420000;
const style = { check: rnd(), careful: rnd(), scout: rnd() * 0.3 };
while (Date.now() < deadline) {
  if (await page.locator('#panel .end').count()) break;
  if (await page.locator('#modal:not([hidden])').count()) {
    if (await page.locator('#loot-range').count()) {
      await page.locator('#loot-range').evaluate((r, v) => { r.value = String(Math.round(v * r.max)); r.dispatchEvent(new Event('input')); }, rnd());
      await page.locator('#loot-confirm').click();
      continue;
    }
    const btns = page.locator('#modal button:not([disabled])');
    const n = await btns.count();
    if (n) await btns.nth(Math.floor(rnd() * n)).click().catch(() => {});
    await page.waitForTimeout(20);
    continue;
  }
  if (await page.locator('#tap-btn').count()) { await page.keyboard.press('Space'); continue; }
  const chat = page.locator('.traveler-card button:not([disabled])');
  if (await chat.count()) {
    if (rnd() < 0.15) await page.locator('.campfire > button').click().catch(() => {});
    else await chat.nth(Math.floor(rnd() * (await chat.count()))).click().catch(() => {});
    continue;
  }
  const cur = await page.evaluate(() => window.__fog.current && { target: window.__fog.current.target });
  if (cur && await page.locator('#send-ridge').count() && !(await page.locator('#busy:not([hidden])').count())) {
    if (rnd() < style.check && await page.locator('#stamp-btn:not([disabled])').count()) { await page.locator('#stamp-btn').click(); await page.waitForTimeout(80); continue; }
    if (rnd() < style.scout) { await clickFog(); await page.waitForTimeout(150); continue; }
    const id = rnd() < 0.7 + style.careful * 0.3 ? cur.target : HOUSES[Math.floor(rnd() * HOUSES.length)].id;
    await clickHouse(id);
    await page.locator(rnd() < 0.5 ? '#send-ridge' : '#send-shelter').click().catch(() => {});
    await page.waitForTimeout(30);
    continue;
  }
  await page.waitForTimeout(30);
}

const data = await page.evaluate(() => window.__sessionData);
if (!data) {
  const tail = await page.evaluate(() => window.__fog.log.events.filter((e) => /stage|run_end|overtime|storm|theft|unfinished/.test(e.type)).map((e) => `${e.t} ${e.stage} ${e.type} ${e.idx ?? ''}`));
  const ui = await page.evaluate(() => ({ modal: document.querySelector('#modal').innerText.slice(0, 200), panel: document.querySelector('#panel').innerText.slice(0, 200) }));
  console.error('FAIL: game did not finish', errors, tail, ui);
  await browser.close();
  process.exit(1);
}
await browser.close();
const ind = data.indicators;
const counts = Object.fromEntries(Object.entries(ind.trials).map(([k, v]) => [k, v.length]));
const expect = { O1: 7, C2: 3, E2: 6, A1: 3, A2: 3, A3: 3, N1: 3, N2: 4 };
const bad = Object.entries(expect).filter(([k, n]) => (k === 'C2' ? counts[k] < n : counts[k] !== n));
console.log(JSON.stringify({ counts, quality: ind.quality, final: data.final, errors }, null, 1));
if (outFile) (await import('fs')).writeFileSync(outFile, JSON.stringify(data));
if (bad.length || errors.length) { console.error('FAIL', bad, errors); process.exit(1); }
console.log('PASS');
