const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-r-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(out + 'migaku_mock.html', 'utf8') }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { ankiSync: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickSubs', out + 'recs.srt');
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await page.click('.tab[data-tab=mine]'); await page.waitForTimeout(800);
  console.log('sentences:', await page.evaluate(() => [...document.querySelectorAll('.rec-row')].map(r => r.querySelector('.mr-top').textContent.replace(/\s+/g, ' ').slice(0, 40) + ' | ' + window.__km.cues[window.__km.mineRecs[+r.dataset.r].i].text)));
  await page.screenshot({ path: out + 'shot_recs.png' });
  await page.click('.mine-views [data-view=grammar]'); await page.waitForTimeout(800);
  console.log('grammar:', await page.evaluate(() => [...document.querySelectorAll('.gr-rec')].map(r => r.textContent.replace(/\s+/g, ' ').slice(0, 90))));
  await page.click('.mine-views [data-view=words]'); await page.waitForTimeout(500);
  console.log('words rows:', await page.$$eval('#mineList .mine-row', e => e.length));
  await page.click('.mine-views [data-view=sentences]'); await page.waitForTimeout(500);
  await page.click('#queueRecs'); console.log('queued:', await page.textContent('#queueCount'));
  console.log('ERR', errors); await ctx.close();
})();
