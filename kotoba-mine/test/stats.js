// 0.31.0: Stats tab (streak, minutes, cards, words known, calendar)
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs'), path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-xn-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 8);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  await page.click('.tab[data-tab=mine]'); await page.waitForTimeout(800);
  // fake 40 days of history: active except 5 days ago; known words growing
  await v(async () => {
    const st = {}, day = k => new Date(Date.now() - k * 864e5).toLocaleDateString('en-CA');
    for (let k = 40; k >= 0; k--) { if (k === 5) continue; st[day(k)] = { watchSec: 600 + (k % 7) * 300, cards: k % 4, shadow: k % 3 }; if (k % 6 === 0) st[day(k)].known = 3000 + (40 - k) * 12; }
    await chrome.storage.local.set({ stats: st });
  });
  await page.click('.tab[data-tab=stats]'); await page.waitForSelector('#stats .st-tiles', { timeout: 5000 });
  const tiles = await page.$$eval('.st-tile', t => t.map(x => x.innerText.replace(/\s+/g, ' ')));
  console.log('  tiles:', tiles.join(' | '));
  check('streak = 5 days (broken 5 days ago), best longer', /^5 day streak best 35/.test(tiles[0]), tiles[0]);
  check('words known with change', /3,480 words known \+/.test(tiles[2]), tiles[2]);
  check('30 bars each chart', await v(() => [...document.querySelectorAll('#stats .st-svg')].slice(0, 2).every(s => s.querySelectorAll('.st-hit').length === 30)));
  check('known words line drawn', await v(() => !!document.querySelector('#stats .st-line')));
  check('calendar cells', await v(() => document.querySelectorAll('#stats rect[class^=st-c]').length > 100));
  await page.hover('#stats .st-svg >> nth=0 >> .st-hit >> nth=29'); await page.waitForTimeout(200);
  console.log('  tip:', await page.textContent('#stTip'));
  check('hover shows the value', await v(() => !document.getElementById('stTip').hidden) && / min$/.test(await page.textContent('#stTip')));
  await page.screenshot({ path: out + 'shot_stats.png' });
  await page.click('[data-sr="7"]'); await page.waitForTimeout(200);
  check('7-day range', await v(() => document.querySelector('#stats .st-svg').querySelectorAll('.st-hit').length === 7));
  await page.click('[data-sr="all"]'); await page.waitForTimeout(200);
  check('all time range', await v(() => document.querySelector('#stats .st-svg').querySelectorAll('.st-hit').length >= 41));
  await page.click('.tab[data-tab=library]'); await page.waitForSelector('#libStats'); await page.click('#libStats'); await page.waitForTimeout(200);
  check('Library links to Stats', await v(() => !document.getElementById('stats').hidden));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
