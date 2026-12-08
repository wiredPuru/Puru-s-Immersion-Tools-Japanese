// ↑ / B while playing: line finishes, video pauses on it, breakdown opens
const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-bp-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  const st = () => page.evaluate(() => { const v = document.getElementById('video'); return { t: +v.currentTime.toFixed(2), paused: v.paused, bd: !document.getElementById('breakdown').hidden, sub: document.getElementById('subLine').textContent.slice(0, 12) }; });
  for (const key of ['ArrowUp', 'b']) {
    await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = 4.3; v.play(); }); await page.waitForTimeout(400);
    await page.mouse.move(5, 5);
    await page.keyboard.press(key); await page.waitForTimeout(150); console.log(key, 'just after:', JSON.stringify(await st()));
    await page.waitForTimeout(3000); console.log(key, 'after 3s:', JSON.stringify(await st()));
    await page.keyboard.press(key); await page.waitForTimeout(200);
  }
  console.log('ERR', errors); await ctx.close();
})();
