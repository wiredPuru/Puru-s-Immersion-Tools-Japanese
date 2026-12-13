// Quality pass: ~6,800 common words "known", a realistic English page. Prints the swapped text.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path'); const ROOT = path.join(__dirname, '../..');
const KM = process.env.KM || path.join(ROOT, 'kotoba-mine/extension'), KE = path.join(ROOT, 'kotoba-everywhere/extension'), OUT = __dirname + '/';
const TEXT = fs.readFileSync(OUT + 'sample.txt', 'utf8').split('\n\n').map(p => `<p>${p}</p>`).join('\n');
const PAGE = `<!doctype html><html><head><title>Sample</title></head><body style="font:17px/2.1 Georgia, serif;max-width:820px;margin:24px auto">${TEXT}</body></html>`;
const plain = el => { const c = el.cloneNode(true); for (const w of [...c.querySelectorAll('.ke-w, .ke-k')]) w.replaceWith(w.dataset.ja || ''); return c.innerText; };
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/keq-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1100, height: 1400 },
    args: [`--disable-extensions-except=${KM},${KE}`, `--load-extension=${KM},${KE}`]
  });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await new Promise(r => setTimeout(r, 250)); sws = ctx.serviceWorkers(); }
  const keSW = sws.find(s => s.url().includes('fkmgenhfagaepfodeafnomflnelmamjk')), kmSW = sws.find(s => s !== keSW);
  const known = JSON.parse(fs.readFileSync(OUT + 'known_big.json', 'utf8'));
  await kmSW.evaluate(async known => chrome.storage.local.set({ migakuWords: known.map(([f, s, r]) => [f, s, r, 0]), migakuMeta: { at: Date.now(), counts: {} } }), known);
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://fkmgenhfagaepfodeafnomflnelmamjk/popup.html');
  let t = Date.now();
  await pop.click('#refresh');
  await pop.waitForFunction(() => /Connected|Not connected/.test(document.getElementById('statusText').textContent), null, { timeout: 60000 });
  console.log('build:', Date.now() - t, 'ms ·', await pop.textContent('#statusText'));
  await ctx.route('https://example.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
  const page = await ctx.newPage();
  t = Date.now();
  await page.goto('https://example.test/');
  await page.waitForSelector('.ke-w');
  await page.waitForTimeout(1500);
  console.log('page swaps:', await page.$$eval('.ke-w', e => e.length), 'in ~', Date.now() - t, 'ms');
  console.log(await page.$eval('body', plain));
  await page.screenshot({ path: OUT + 'shot_quality.png' });
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
