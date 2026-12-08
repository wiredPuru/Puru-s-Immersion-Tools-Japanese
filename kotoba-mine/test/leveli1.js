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
  await page.setInputFiles('#pickDict', out + 'jpdb_freq.zip');
  await page.waitForFunction(() => /Installed JPDB/.test(document.getElementById('dictProgress').textContent), null, { timeout: 160000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.click('#btnSync');
  await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await page.click('.tab[data-tab=level]');
  await page.waitForSelector('#lvWords .lw-row', { timeout: 90000 });
  console.log('rows:', await page.$$eval('#lvWords .lw-row', es => es.map(e => e.textContent.replace(/\s+/g, ' '))));
  const more = await page.$('#lvWords [data-lwmore]');
  if (more) { await more.click(); await page.waitForTimeout(200); console.log('lines:', await page.$$eval('#lvWords .lw-lines:not([hidden]) .lw-line', es => es.map(e => e.textContent))); 
    await page.click('#lvWords .lw-lines:not([hidden]) .lw-line >> nth=1'); await page.waitForTimeout(300); console.log('t:', await page.evaluate(() => document.getElementById('video').currentTime)); }
  await page.check('#lwI1Only'); await page.waitForTimeout(200);
  console.log('i1only visible:', await page.$$eval('#lvWords .lw-row', es => es.filter(e => getComputedStyle(e).display !== 'none').length));
  await page.uncheck('#lwI1Only');
  if (more) await more.click().catch(() => {}), await more.click().catch(() => {});
  await page.screenshot({ path: out + 'shot_level_i1.png' });
  console.log('errors:', errors);
  await ctx.close();
})();
