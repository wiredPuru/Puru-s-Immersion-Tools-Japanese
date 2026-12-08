const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ja-' + Date.now(), {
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
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'test.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 2; });
  await page.waitForTimeout(400);
  const st = () => page.evaluate(() => { const e = document.getElementById('subLine'); const c = getComputedStyle(e); return [document.getElementById('subLayer').className, c.filter, c.visibility, document.getElementById('vJa').textContent]; });
  console.log('start', await st());
  await page.mouse.move(5, 300);
  await page.keyboard.press('j'); await page.waitForTimeout(300); console.log('J1', await st());
  await page.keyboard.press('j'); await page.waitForTimeout(300); console.log('J2', await st());
  await page.click('#btnSubs'); await page.waitForTimeout(200);
  await page.click('#subMenu [data-seg="subJa"][data-v="show"], #subMenu button:has-text("Show") >> nth=0').catch(e => console.log('menu click failed', e.message.slice(0, 80)));
  await page.waitForTimeout(300); console.log('menu show', await st());
  console.log('errors', errors);
  await ctx.close();
})();
