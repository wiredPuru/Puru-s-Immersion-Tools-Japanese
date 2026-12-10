// 0.28.1: the pop-up dictionary opens after you stay on a word for popupDelay seconds (default 1)
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pd-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 1.5; }); await page.waitForTimeout(500);
  check('default delay is 1 s', await page.evaluate(() => window.__km.settings.popupDelay === 1));
  const hidden = () => page.evaluate(() => document.getElementById('popup').hidden);
  await page.hover('#subLine .w >> nth=0'); await page.waitForTimeout(500);
  check('not open after 0.5 s', await hidden());
  await page.waitForTimeout(800);
  check('open after 1.3 s', !(await hidden()));
  await page.keyboard.press('Escape'); await page.mouse.move(5, 5); await page.waitForTimeout(200);
  // passing over a word quickly opens nothing (headless input here lags ~1 s per mouse move, so use a 3 s delay for this check)
  await page.evaluate(() => { window.__km.settings.popupDelay = 3; });
  const bx = await page.locator('#subLine .w >> nth=0').boundingBox();
  await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.waitForTimeout(300); await page.mouse.move(5, 5); await page.waitForTimeout(3200);
  check('a quick pass opens nothing', await hidden());
  // the setting is in Settings → Player
  await page.click('#btnSettings'); await page.waitForTimeout(200);
  check('setting in Settings', await page.evaluate(() => { const i = document.querySelector('[name=popupDelay]'); return !!i && +i.value === window.__km.settings.popupDelay; }));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
