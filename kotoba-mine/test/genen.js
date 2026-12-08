// Generate English subtitles from the Japanese via the (stub) companion
const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ge-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.getElementById('dlgDicts').open && document.getElementById('dlgDicts').close());
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await page.evaluate(() => { document.getElementById('dlgDicts').open && document.getElementById('dlgDicts').close(); const v = document.getElementById('video'); v.pause(); });
  await page.click('#nudgeTest', { timeout: 1 }).catch(() => {});
  await page.click('#offPlus'); await page.click('#offPlus'); // JP +0.2
  await page.click('#btnSubs'); await page.waitForTimeout(300);
  console.log('menu item:', await page.textContent('[data-act=genEn]'));
  await page.click('[data-act=genEn]');
  await page.waitForFunction(() => !window.__km.genEn && window.__km.enCues && window.__km.enCues.length, null, { timeout: 60000 });
  console.log('EN cues:', await page.evaluate(() => JSON.stringify(window.__km.enCues.map(c => [c.start, c.text]))), '| name', await page.evaluate(() => window.__km.enName));
  await page.evaluate(() => { document.getElementById('video').currentTime = 4.5; }); await page.waitForTimeout(300);
  console.log('shown at 4.5 s:', await page.textContent('#subEn'), '| JP', (await page.textContent('#subLine')).slice(0, 6), '| en offset', await page.evaluate(() => enShift()));
  console.log('toasts:', await page.textContent('#toasts'));
  await page.click('#btnSubs'); await page.waitForTimeout(300);
  console.log('menu after:', await page.textContent('[data-act=genEn]'), '| EN list:', await page.evaluate(() => [...document.querySelectorAll('#subMenu .src[data-src^=en]')].map(b => b.textContent).join(' | ')));
  console.log('ERR', errors); await ctx.close();
})();
