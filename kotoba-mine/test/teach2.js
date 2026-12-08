const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-t-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1200, height: 800 }, acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await ctx.route('https://study.migaku.com/**', r => r.request().resourceType() === 'document' ? r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(out + 'migaku_mock.html', 'utf8') }) : r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await ctx.route('https://api.migaku.io/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.waitForFunction(() => window.__km && window.__km.settings);
  await page.evaluate(() => { chrome.permissions.request = async () => true; });
  await page.click('#btnSettings'); await page.click('#btnTeach');
  await page.waitForFunction(() => !document.getElementById('teachGo').disabled, null, { timeout: 30000 }).catch(() => {});
  console.log('msg:', (await page.textContent('#teachMsg')).slice(0, 90));
  await mig.waitForFunction(() => document.title === 'ready');
  await mig.evaluate(() => {
    fetch('/api/page-call', { method: 'POST', headers: { authorization: 'Bearer SECRET123', 'content-type': 'application/json' }, body: JSON.stringify({ a: 1, token: 'SECRET123' }) });
    const src = `fetch('https://api.migaku.io/sync/push', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer SECRET123' }, body: JSON.stringify({ words: [{ dictForm: '特徴', knownStatus: 'KNOWN' }], accessToken: 'SECRET123' }) }).then(() => postMessage('done'));`;
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    return new Promise(r => w.onmessage = r);
  });
  await page.bringToFront();
  const dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await page.click('#teachGo'); const d = await dl;
  if (d) { await d.saveAs(out + 'out_capture2.json'); const c = fs.readFileSync(out + 'out_capture2.json', 'utf8'); const j = JSON.parse(c);
    console.log('secret leaked?', c.includes('SECRET123'));
    console.log('network:', JSON.stringify(j.network.map(r => [r.method, r.url, r.fromWorker, r.status, r.body, r.headers])));
    console.log('page:', j.pageRequests.length, j.hookError, '| pending', JSON.stringify(j.pending), '| localSync', JSON.stringify(j.localSync).slice(0, 120)); }
  console.log('msg:', (await page.textContent('#teachMsg')).slice(0, 140));
  console.log('ERR', errors); await ctx.close();
})();
