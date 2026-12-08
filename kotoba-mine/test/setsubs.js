const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-st-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.click('#btnSettings'); await page.click('.set-tab[data-tab="Subtitles"]');
  const v = () => page.evaluate(() => [getComputedStyle(document.documentElement).getPropertyValue('--sub-bottom'), getComputedStyle(document.documentElement).getPropertyValue('--sub-en-size'), document.getElementById('subLayer').className]);
  console.log('before', await v());
  await page.fill('[name=subBottom]', '20'); await page.fill('[name=subEnSize]', '30');
  await page.selectOption('[name=subJa]', 'blur'); await page.selectOption('[name=subEnPos]', 'above');
  console.log('preview', await v());
  await page.click('#dlgSettings button[value=save], #dlgSettings [data-d=save]').catch(e => console.log('save?', e.message.slice(0, 60)));
  await page.waitForTimeout(300);
  console.log('saved', await v(), await page.evaluate(() => [window.__km.settings.subJa, window.__km.settings.subBottom]));
  console.log('errors', errors);
  await ctx.close();
})();
