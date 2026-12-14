// "Common nouns" (exposure): the most common plain Japanese nouns show up even when you don't know them yet.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const KM = process.env.KM || path.join(ROOT, 'kotoba-mine/extension'), KE = path.join(ROOT, 'kotoba-everywhere/extension'), OUT = __dirname + '/';
const PAGE = `<!doctype html><html><body style="font:18px/2 Georgia,serif;max-width:760px;margin:30px auto">
<p id="p1">My family lives in a small town by the sea. Every morning my mother opens the window and looks at the mountain.</p>
<p id="p2">I work at a school. We answer questions. She left the room and went to the hospital with her friend.</p>
<p id="p3">The teacher put the book on the desk next to my cat.</p></body></html>`;
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/kecom-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1100, height: 400 },
    args: [`--disable-extensions-except=${KM},${KE}`, `--load-extension=${KM},${KE}`] });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await new Promise(r => setTimeout(r, 250)); sws = ctx.serviceWorkers(); }
  const keSW = sws.find(s => s.url().includes('fkmgenhfagaepfodeafnomflnelmamjk')), kmSW = sws.find(s => s !== keSW);
  const known = '猫:ねこ 本:ほん'.split(' ').map(x => x.split(':'));
  await kmSW.evaluate(k => chrome.storage.local.set({ migakuWords: k.map(([f, r]) => [f, 'KNOWN', r, 0]), migakuMeta: { at: Date.now(), counts: {} } }), known);
  const pop = await ctx.newPage();
  await pop.setViewportSize({ width: 340, height: 640 });
  await pop.goto('chrome-extension://fkmgenhfagaepfodeafnomflnelmamjk/popup.html');
  await pop.click('#refresh');
  await pop.waitForFunction(() => /Connected|Not connected/.test(document.getElementById('statusText').textContent), null, { timeout: 60000 });
  await ctx.route('https://example.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  const page = await ctx.newPage();
  await page.goto('https://example.test/');
  await page.waitForSelector('.ke-w', { timeout: 15000 });
  await page.waitForTimeout(800);
  const swaps = () => page.$$eval('.ke-w', ws => ws.map(w => w.dataset.en + '→' + w.dataset.ja).join(' '));
  const before = await swaps();
  console.log('known only :', before);
  // turn Common nouns on from the popup
  await pop.bringToFront();
  await pop.click('#statuses [data-s="COMMON"]');
  await pop.waitForSelector('#commonRow:not([hidden])');
  await pop.waitForFunction(() => /plain nouns/.test(document.getElementById('commonCount').textContent), null, { timeout: 20000 });
  console.log('popup:', await pop.textContent('#commonCount'));
  await pop.screenshot({ path: OUT + 'shot_common_popup.png' });
  await page.bringToFront();
  await page.waitForTimeout(2000);
  const after = await swaps();
  console.log('common on  :', after);
  const st = await page.evaluate(() => { const w = [...document.querySelectorAll('.ke-w')].find(w => w.dataset.en === 'family'); return w ? 'ok' : 'missing'; });
  await page.screenshot({ path: OUT + 'shot_common.png' });
  const ok = !/family/.test(before) && /family→家族/.test(after) && /window→窓/.test(after) && /mountain→山/.test(after) && /cat→猫/.test(after) && /book→本/.test(after)
    && !/work→|answer→|left→/.test(after) && st === 'ok';
  // and off again
  await pop.bringToFront(); await pop.click('#statuses [data-s="COMMON"]'); await page.bringToFront(); await page.waitForTimeout(2000);
  const off = await swaps();
  console.log('common off :', off);
  console.log(ok && !/family/.test(off) ? 'PASS' : 'FAIL');
  await ctx.close();
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
