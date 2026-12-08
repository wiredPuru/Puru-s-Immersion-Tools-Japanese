const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-kn-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const errors = [];
  const mig = await ctx.newPage();
  await mig.goto('https://study.migaku.com/');
  await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  console.log('chip before sync hidden:', await page.$eval('#compChip', e => e.hidden));
  await page.click('#btnSync');
  await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  console.log('chip:', await page.textContent('#compChip'), '|', await page.getAttribute('#compChip', 'title'));
  console.log('all rows:', await page.$$eval('#transcript .cue', e => e.length), 'kn rows:', await page.$$eval('#transcript .cue.kn', e => e.map(x => x.querySelector('.tx').textContent)));
  await page.click('#compChip');
  await page.waitForTimeout(300);
  console.log('filter:', await page.$eval('#lineFilter', e => e.value), 'visible:', await page.$$eval('#transcript .cue', es => es.filter(e => getComputedStyle(e).display !== 'none').length), 'note:', await page.textContent('.filter-note'));
  await page.screenshot({ path: out + 'shot_known_head.png' }); console.log('wrap:', await page.$eval('#lineTestWrap', e => [e.hidden, JSON.stringify(e.getBoundingClientRect())]));
  await page.check('#lineTest');
  await page.waitForTimeout(200);
  const vis = await page.$$('#transcript .cue.keep .check-btn');
  if (vis.length) { await vis[0].click(); await page.waitForTimeout(200); console.log('check:', await page.textContent('#transcript .check-en')); }
  await page.screenshot({ path: out + 'shot_known.png' });
  await page.selectOption('#lineFilter', 'i1'); await page.waitForTimeout(200);
  console.log('i1 visible:', await page.$$eval('#transcript .cue', es => es.filter(e => getComputedStyle(e).display !== 'none').length));
  await page.selectOption('#lineFilter', 'all');
  console.log('errors:', errors);
  await ctx.close();
})();
