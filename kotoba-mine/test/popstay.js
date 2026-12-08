// Pop-up stays open off the word; closes on same-word click, video click, Esc
const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ps-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  const st = () => page.evaluate(() => ({ popup: !document.getElementById('popup').hidden, paused: document.getElementById('video').paused }));
  const hoverWord = async () => {
    await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = 4.2; v.play(); }); await page.waitForTimeout(300);
    const w = page.locator('#subLine .w').filter({ hasText: '特徴' }).first(); await w.hover(); await page.waitForTimeout(600); return w;
  };
  let w = await hoverWord(); console.log('hover:', JSON.stringify(await st()));
  await page.mouse.move(300, 120, { steps: 5 }); await page.waitForTimeout(500); console.log('mouse away (not clicked):', JSON.stringify(await st()));
  await page.click('#ppSay'); await page.waitForTimeout(300); console.log('clicked 🔊:', JSON.stringify(await st()));
  await page.mouse.click(300, 200); await page.waitForTimeout(400); console.log('clicked video:', JSON.stringify(await st()));
  w = await hoverWord(); await w.click(); await page.waitForTimeout(400); console.log('clicked same word:', JSON.stringify(await st()));
  w = await hoverWord(); await page.mouse.move(300, 120); await page.keyboard.press('Escape'); await page.waitForTimeout(300); console.log('Esc:', JSON.stringify(await st()));
  await page.mouse.click(300, 200); await page.waitForTimeout(300); console.log('video click with no pop-up toggles:', JSON.stringify(await st()));
  console.log('ERR', errors); await ctx.close();
})();
