const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-p2-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } }));
  await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', out + 'test_subs.mkv');
  await page.waitForFunction(() => window.__km.cues.length > 0, null, { timeout: 15000 });
  console.log('cues', await page.evaluate(() => JSON.stringify(window.__km.cues)), 'track select:', await page.evaluate(() => document.getElementById('subTrack').innerText));
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 4.6; });
  await page.waitForTimeout(700);
  console.log('subline html:', (await page.innerHTML('#subLine')).slice(0, 300));
  await page.screenshot({ path: out + 'shot_furigana.png' });
  await page.setInputFiles('#pickVideo', out + 'test_hevc.mkv');
  await page.waitForTimeout(2000);
  console.log('toasts:', await page.textContent('#toasts'));
  await page.screenshot({ path: out + 'shot_codec.png' });
  console.log('ERRORS', errors);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
