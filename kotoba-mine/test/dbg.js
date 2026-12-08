const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-d-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = ctx.pages().find(p => p.url().includes('player.html')) || await ctx.newPage();
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickDict', out + 'en.zip'); await page.waitForFunction(() => /Installed/.test(document.getElementById('dictProgress').textContent));
  console.log(await page.evaluate(async () => { const w = JP.groupTokens(window.__km.tokenizer.tokenize('特徴がある'))[0]; const i = await lookupWord(w); return [candidates(w), i.word, (await DictDB.lookup(candidates(w))).map(r => r.e)]; }));
  await ctx.close();
})();
