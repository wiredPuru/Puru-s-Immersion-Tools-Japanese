const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-mw-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await ctx.route('https://study.migaku.com/**', r => /robots\.txt/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/plain', body: 'User-agent: *' }) : r.request().resourceType() === 'document' ? r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(out + 'migaku_mock2.html', 'utf8') }) : r.fulfill({ status: 404, body: '' }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const rob = await ctx.newPage(); await rob.goto('https://study.migaku.com/robots.txt');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { ankiSync: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickDict', out + 'en.zip'); await page.waitForFunction(() => document.getElementById('dictProgress').textContent.includes('Installed'), null, { timeout: 60000 }); await page.keyboard.press('Escape');
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await page.evaluate(async () => { await chrome.storage.local.set({ wordMarks: { 顔: 'KNOWN' }, ankiWords: [['特徴', 'KNOWN', 30, 0], ['天気', 'LEARNING', 5, 0], ['完璧', 'KNOWN', 40, 0], ['学校', 'LEARNING', 3, 0], ['食べる', 'KNOWN', 50, 0]] }); await Migaku.load(); });
  await page.click('#btnSettings'); await page.click('#btnMigakuSend'); await page.waitForTimeout(800);
  console.log('sources:', (await page.textContent('#mgSources')).replace(/\s+/g, ' '));
  console.log('list:', await page.$$eval('.mg-row', r => r.map(x => x.textContent)));
  await page.click('#mgSend'); await page.waitForTimeout(1500);
  console.log('msg1:', await page.textContent('#mgMsg'));
  if (await page.$('#mgCloseTabs')) { await page.click('#mgCloseTabs'); await page.waitForTimeout(500); await page.click('#mgSend'); }
  await page.waitForFunction(() => /Wrote|Nothing was sent/.test(document.getElementById('mgMsg').textContent), null, { timeout: 30000 });
  console.log('msg2:', (await page.textContent('#mgMsg')).slice(0, 200));
  await page.screenshot({ path: out + 'shot_mgsend.png' });
  // read the DB back as Migaku would see it
  const mig2 = await ctx.newPage(); await mig2.goto('https://study.migaku.com/'); await mig2.waitForFunction(() => document.title === 'ready');
  const rows = await page.evaluate(async () => { const r = await Migaku.readRows(); return { rows: r.rows.map(x => [x[0], x[1], x[7], x[5], x[14]]), cols: r.cols, hist: r.extra.wordHistory.rows.map(x => [x[1], x[8], x[9], x[10], x[11], x[14]]) }; });
  console.log('cols', rows.cols.join(','));
  console.log('WordList [form, reading, status, mod, isPendingApply]:'); rows.rows.forEach(r => console.log('  ', JSON.stringify(r)));
  console.log('wordHistory [form, day, status, prev, origin, pendingApply]:'); rows.hist.forEach(r => console.log('  ', JSON.stringify(r)));
  console.log('backups:', await page.evaluate(async () => (await MigakuWrite.backups()).length));
  console.log('pending left:', await page.evaluate(async () => JSON.stringify(await MigakuWrite.pending())));
  // restore
  await mig2.close();
  await page.click('#mgRestore'); await page.waitForTimeout(300); await page.click('#mgMsg [data-at]'); await page.waitForTimeout(2500);
  console.log('restore:', await page.textContent('#mgMsg'));
  const mig3 = await ctx.newPage(); await mig3.goto('https://study.migaku.com/'); await mig3.waitForFunction(() => document.title === 'ready');
  console.log('after restore:', await page.evaluate(async () => (await Migaku.readRows()).rows.map(x => x[0] + ':' + x[7]).join(' ')));
  console.log('ERR', errors); await ctx.close();
})();
