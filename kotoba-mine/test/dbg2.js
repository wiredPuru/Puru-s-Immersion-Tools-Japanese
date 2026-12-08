const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-d2-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await ctx.route('https://study.migaku.com/**', r => /robots\.txt/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/plain', body: 'User-agent: *' }) : r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(out + 'migaku_mock2.html', 'utf8') }));
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.waitForTimeout(1500);
  console.log(await page.evaluate(async () => {
    const tab = await chrome.tabs.create({ url: 'https://study.migaku.com/robots.txt', active: false });
    await new Promise(r => setTimeout(r, 2000));
    const t = await chrome.tabs.get(tab.id);
    let a, b, c;
    try { a = await chrome.tabs.sendMessage(tab.id, { type: 'km-ping' }); } catch (e) { a = 'ERR ' + e.message; }
    try { b = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['migaku-sync.js'] }); b = 'ok'; } catch (e) { b = 'ERR ' + e.message; }
    try { c = await chrome.tabs.sendMessage(tab.id, { type: 'km-ping' }); } catch (e) { c = 'ERR ' + e.message; }
    return { url: t.url, status: t.status, a, b, c };
  }));
  await ctx.close();
})();
