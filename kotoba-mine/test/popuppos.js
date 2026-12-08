const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-p-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1200, height: 700 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', pitchAudio: 'off', wordAudio: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickDict', out + 'en.zip'); await page.waitForFunction(() => document.getElementById('dictProgress').textContent.includes('Installed'), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.setInputFiles('#pickSubsEn', out + 'test_en.srt');
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  for (const [bottom, name] of [[7, 'low'], [60, 'high']]) {
    await page.evaluate(b => { window.__km.settings.subBottom = b; document.getElementById('subLayer').style.bottom = b + '%'; const v = document.getElementById('video'); v.pause(); v.currentTime = 4.6; }, bottom);
    await page.waitForTimeout(600);
    for (const w of ['特徴', '顔']) {
      await page.mouse.move(5, 5); await page.waitForTimeout(300);
      await page.locator('#subLine .w', { hasText: w }).first().hover();
      await page.waitForSelector('#popup:not([hidden]) .pp-word'); await page.waitForTimeout(1200);
      const g = await page.evaluate(() => { const p = document.getElementById('popup').getBoundingClientRect(), s = document.getElementById('subLine').getBoundingClientRect(), e = document.getElementById('subEn').getBoundingClientRect(); return { popTop: Math.round(p.top), popBottom: Math.round(p.bottom), subTop: Math.round(s.top), subBottom: Math.round(s.bottom), enTop: Math.round(e.top), enBottom: Math.round(e.bottom) }; });
      console.log(name, w, JSON.stringify(g), 'overlaps:', !(g.popBottom <= Math.min(g.subTop, g.enTop) || g.popTop >= Math.max(g.subBottom, g.enBottom)));
    }
    await page.screenshot({ path: out + `shot_popuppos_${name}.png` });
  }
  console.log('ERR', errors); await ctx.close();
})();
