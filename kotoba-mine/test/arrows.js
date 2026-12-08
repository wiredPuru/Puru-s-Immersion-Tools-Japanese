const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ar-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', hotkeys: { card: 'q', cardContext: 'Q', breakdown: 'b', transcript: 't', prevLine: 'a', nextLine: 'd', replay: 's', playPause: ' ', back5: 'ArrowLeft', fwd5: 'ArrowRight', mine: 'x' } } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  console.log('migrated:', JSON.stringify(await page.evaluate(() => { const h = window.__km.settings.hotkeys; return [h.prevLine, h.nextLine, h.replay, h.breakdown, h.back5, h.fwd5, h.mine]; })));
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  const t = () => page.evaluate(() => +document.getElementById('video').currentTime.toFixed(2));
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 5.5; }); await page.waitForTimeout(400);
  await page.mouse.move(5, 5);
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300); console.log('↓ replay ->', await t());
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); console.log('→ next ->', await t());
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300); console.log('← prev ->', await t());
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(500); console.log('↑ breakdown open:', await page.evaluate(() => !document.getElementById('breakdown').hidden));
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(300); console.log('↑ again closes:', await page.evaluate(() => document.getElementById('breakdown').hidden));
  await page.keyboard.press('a'); await page.waitForTimeout(300); console.log('A back5 ->', await t());
  await page.keyboard.press('Shift+?'); await page.waitForTimeout(300); console.log('menu labels:', await page.$$eval('#keysList button.key', b => b.slice(0, 16).map(x => x.dataset.k + '=' + x.textContent).join(' ')));
  console.log('ERR', errors); await ctx.close();
})();
