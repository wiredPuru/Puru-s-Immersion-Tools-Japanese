const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-k-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1200, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.waitForFunction(() => window.__km && window.__km.settings);
  await page.keyboard.press('Shift+?'); await page.waitForTimeout(300);
  console.log('open after ?:', await page.evaluate(() => document.getElementById('dlgKeys').open));
  await page.click('#keysList button[data-k=card]'); await page.keyboard.press('x'); await page.waitForTimeout(200);
  console.log('card ->', await page.textContent('#keysList button[data-k=card]'), '|', await page.textContent('#keysMsg'));
  await page.click('#keysList button[data-k=card]'); await page.keyboard.press('b'); await page.waitForTimeout(200);
  console.log('clash:', await page.textContent('#keysMsg'), '| breakdown now', await page.textContent('#keysList button[data-k=breakdown]'));
  await page.click('#keysList button[data-k=replay]'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  console.log('esc while waiting keeps open:', await page.evaluate(() => document.getElementById('dlgKeys').open), await page.textContent('#keysList button[data-k=replay]'));
  await page.screenshot({ path: out + 'shot_keys.png' });
  const st = await page.evaluate(async () => (await chrome.storage.local.get('settings')).settings.hotkeys);
  console.log('saved card/breakdown:', st.card, st.breakdown);
  await page.mouse.click(10, 10); await page.waitForTimeout(200);
  console.log('closed by outside click:', !(await page.evaluate(() => document.getElementById('dlgKeys').open)));
  await page.click('#btnKeys'); console.log('button opens:', await page.evaluate(() => document.getElementById('dlgKeys').open));
  await page.click('#keysReset'); console.log('reset card:', await page.textContent('#keysList button[data-k=card]'));
  console.log('ERR', errors); await ctx.close();
})();
