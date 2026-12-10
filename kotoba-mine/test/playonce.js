const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const EXT = require('path').join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-po-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = ctx.pages().find(p => p.url().includes('player.html')) || await ctx.newPage();
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'test.srt');
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 4.5; });
  await page.waitForTimeout(400);
  await page.keyboard.press('b');
  await page.waitForSelector('#bdPlay');
  await page.click('#bdPlay');
  await page.waitForTimeout(3500);
  const r = await page.evaluate(() => ({ t: document.getElementById('video').currentTime.toFixed(2), paused: document.getElementById('video').paused, sub: document.getElementById('subLine').textContent }));
  console.log(r);
  await ctx.close();
})();
