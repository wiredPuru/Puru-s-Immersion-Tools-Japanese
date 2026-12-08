const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ds-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 700 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  for (const d of ['dlgKeys', 'dlgSettings', 'dlgDicts']) {
    await page.evaluate(id => document.getElementById(id).showModal(), d); await page.waitForTimeout(200);
    console.log(d, await page.evaluate(id => { const g = document.getElementById(id), f = g.querySelector(':scope > form'); return { dialogScrolls: g.scrollHeight > g.clientHeight, formScrolls: f ? f.scrollHeight > f.clientHeight : null }; }, d));
    await page.evaluate(id => document.getElementById(id).close(), d);
  }
  await ctx.close();
})();
